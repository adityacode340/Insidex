import json
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone

import requests

import config


_worker = None
_stop_event = threading.Event()
_wake_event = threading.Event()
_db_lock = threading.Lock()
_auth_lock = threading.Lock()
_last_connection_state = None
_auth_warning_logged = False
_last_auth_attempt = 0
_waiting_for_auth_logged = False
_db_initialized = False


def _connect():
    global _db_initialized
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    new_database = not config.OUTBOX_PATH.exists()
    connection = sqlite3.connect(config.OUTBOX_PATH, timeout=10)
    connection.execute("PRAGMA busy_timeout=10000")
    try:
        if new_database:
            connection.execute("PRAGMA journal_mode=WAL")
        if not _db_initialized:
            connection.execute("""
                CREATE TABLE IF NOT EXISTS pending_events (
                    event_id TEXT PRIMARY KEY,
                    owner_id TEXT NOT NULL DEFAULT '',
                    payload TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0
                )
            """)
            columns = {row[1] for row in connection.execute("PRAGMA table_info(pending_events)").fetchall()}
            if "owner_id" not in columns:
                connection.execute("ALTER TABLE pending_events ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''")
            connection.execute("""
                CREATE TABLE IF NOT EXISTS rejected_events (
                    event_id TEXT PRIMARY KEY,
                    owner_id TEXT NOT NULL DEFAULT '',
                    payload TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    rejected_at TEXT NOT NULL,
                    reason TEXT NOT NULL
                )
            """)
            rejected_columns = {row[1] for row in connection.execute("PRAGMA table_info(rejected_events)").fetchall()}
            if "owner_id" not in rejected_columns:
                connection.execute("ALTER TABLE rejected_events ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''")
            _db_initialized = True
    except Exception:
        connection.close()
        raise
    return connection


@contextmanager
def _database():
    connection = _connect()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def _set_connection_state(online, detail=""):
    global _last_connection_state
    state = bool(online)
    if state != _last_connection_state:
        label = "connected" if state else "unreachable"
        print(f"[NETWORK] InsideX backend is {label} at {config.API_BASE_URL}{': ' + detail if detail else ''}")
        _last_connection_state = state


def queue_depth():
    try:
        with _db_lock, _database() as connection:
            pending = connection.execute("SELECT COUNT(*) FROM pending_events WHERE owner_id = ? AND owner_id != ''", (config.AGENT_USER_ID,)).fetchone()[0]
            other_account = connection.execute("SELECT COUNT(*) FROM pending_events WHERE owner_id != ? AND owner_id != ''", (config.AGENT_USER_ID,)).fetchone()[0]
            unassigned = connection.execute("SELECT COUNT(*) FROM pending_events WHERE owner_id = ''").fetchone()[0]
            rejected = connection.execute("SELECT COUNT(*) FROM rejected_events WHERE owner_id = ? AND owner_id != ''", (config.AGENT_USER_ID,)).fetchone()[0]
            other_rejected = connection.execute("SELECT COUNT(*) FROM rejected_events WHERE owner_id != ? AND owner_id != ''", (config.AGENT_USER_ID,)).fetchone()[0]
            recent_rejections = connection.execute("SELECT rejected_at, reason FROM rejected_events WHERE owner_id = ? ORDER BY rejected_at DESC LIMIT 5", (config.AGENT_USER_ID,)).fetchall()
        return {"pending": pending, "other_account": other_account, "unassigned": unassigned, "rejected": rejected, "other_rejected": other_rejected, "recent_rejections": recent_rejections, "path": str(config.OUTBOX_PATH)}
    except (sqlite3.Error, OSError) as error:
        return {"pending": None, "rejected": None, "path": str(config.OUTBOX_PATH), "error": str(error)}


def send_activity(activity_type, action, details):
    event_id = str(uuid.uuid4())
    data = {
        "deviceId": config.DEVICE_ID,
        "deviceName": config.DEVICE_NAME,
        "operatingSystem": config.OPERATING_SYSTEM,
        "username": config.USERNAME,
        "activityType": activity_type,
        "action": action,
        "details": details,
        "eventId": event_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    try:
        with _db_lock, _database() as connection:
            connection.execute(
                "INSERT INTO pending_events (event_id, owner_id, payload, created_at) VALUES (?, ?, ?, ?)",
                (event_id, config.AGENT_USER_ID, json.dumps(data, ensure_ascii=False), data["timestamp"]),
            )
        _wake_event.set()
        print(f"[QUEUED] {activity_type}/{action} · event {event_id[:8]}")
    except (sqlite3.Error, OSError) as error:
        print(f"[AGENT ERROR] Could not persist activity locally; this event may be lost: {error}")
    return event_id


def _refresh_token():
    global _auth_warning_logged, _last_auth_attempt, _waiting_for_auth_logged
    with _auth_lock:
        now = time.monotonic()
        if now - _last_auth_attempt < 30:
            return False
        _last_auth_attempt = now
        if not config.AGENT_EMAIL or not config.AGENT_PASSWORD:
            try:
                import os

                settings_path = config.DATA_DIR / "agent-settings.json"
                if os.name == "nt" and settings_path.exists():
                    import win32crypt

                    settings = json.loads(settings_path.read_text(encoding="utf-8-sig"))
                    saved_user_id = str(settings.get("employeeId", ""))
                    if config.AGENT_USER_ID and saved_user_id != str(config.AGENT_USER_ID):
                        config.AGENT_SUSPENDED = True
                        print("[ACCESS] Saved credentials do not match this employee identity. Monitoring stopped; re-run installation to enroll this account.")
                        return False
                    encrypted = bytes.fromhex(settings.get("encryptedPassword", ""))
                    if encrypted:
                        _, decrypted = win32crypt.CryptUnprotectData(encrypted, None, None, None, 0)
                        config.AGENT_EMAIL = settings.get("email", "")
                        config.AGENT_PASSWORD = decrypted.decode("utf-16-le").rstrip("\x00")
            except Exception as error:
                config.AGENT_SUSPENDED = True
                if not _auth_warning_logged:
                    print(f"[ACCESS] Could not load the Windows-protected employee credential; monitoring stopped: {error}")
                    _auth_warning_logged = True
        if not config.AGENT_EMAIL or not config.AGENT_PASSWORD:
            if not _auth_warning_logged:
                print("[AUTH WARNING] The agent token needs renewal. A manually started agent may need you to sign in again.")
                _auth_warning_logged = True
            return False
        try:
            response = requests.post(
                f"{config.API_BASE_URL}/auth/login",
                json={"email": config.AGENT_EMAIL, "password": config.AGENT_PASSWORD, "role": "employee"},
                timeout=10,
            )
            result = response.json()
            if not isinstance(result, dict):
                result = {}
            user = result.get("user") if isinstance(result.get("user"), dict) else {}
            if response.ok and result.get("token") and user.get("role") == "employee":
                refreshed_user_id = str(user.get("id", ""))
                if config.AGENT_USER_ID and refreshed_user_id != str(config.AGENT_USER_ID):
                    config.AGENT_SUSPENDED = True
                    print("[AUTH ERROR] The saved account identity changed; queued events will not be sent to a different employee.")
                    return False
                config.AGENT_TOKEN = result["token"]
                config.AGENT_USER_ID = refreshed_user_id
                _auth_warning_logged = False
                _waiting_for_auth_logged = False
                print("[AUTH] Agent session refreshed; collection continued without restarting.")
                return True
            if response.status_code in (401, 403):
                config.AGENT_SUSPENDED = True
                message = result.get("message", "The saved employee account is no longer authorized")
                print(f"[ACCESS] {message}. Monitoring has stopped; re-enroll this device after access is restored.")
                return False
            if not _auth_warning_logged:
                print(f"[AUTH ERROR] Could not refresh the employee session: {result.get('message', response.status_code)}")
                _auth_warning_logged = True
        except (requests.RequestException, ValueError) as error:
            if not _auth_warning_logged:
                print(f"[AUTH ERROR] Could not refresh the employee session: {error}")
                _auth_warning_logged = True
        return False


def _next_event():
    with _db_lock, _database() as connection:
        row = connection.execute(
            "SELECT event_id, payload, attempts FROM pending_events WHERE owner_id = ? ORDER BY created_at, event_id LIMIT 1",
            (config.AGENT_USER_ID,),
        ).fetchone()
    return row


def _mark_delivered(event_id):
    with _db_lock, _database() as connection:
        connection.execute("DELETE FROM pending_events WHERE event_id = ?", (event_id,))


def _mark_retry(event_id):
    with _db_lock, _database() as connection:
        connection.execute("UPDATE pending_events SET attempts = attempts + 1 WHERE event_id = ?", (event_id,))


def _mark_rejected(event_id, payload, reason):
    now = datetime.now(timezone.utc).isoformat()
    with _db_lock, _database() as connection:
        connection.execute(
            "INSERT OR REPLACE INTO rejected_events (event_id, owner_id, payload, created_at, rejected_at, reason) VALUES (?, ?, ?, ?, ?, ?)",
            (event_id, config.AGENT_USER_ID, payload, now, now, reason[:1000]),
        )
        connection.execute("DELETE FROM pending_events WHERE event_id = ?", (event_id,))


def _deliver_one(event_id, payload, attempts):
    try:
        response = requests.post(
            config.API_URL,
            json=json.loads(payload),
            headers={"Authorization": f"Bearer {config.AGENT_TOKEN}"},
            timeout=(5, 15),
        )
        if response.status_code in (200, 201):
            _mark_delivered(event_id)
            _set_connection_state(True)
            print(f"[SENT] Activity confirmed by backend · event {event_id[:8]}")
            return 0.05

        try:
            result = response.json()
        except ValueError:
            result = {}
        if not isinstance(result, dict):
            result = {}
        message = result.get("message", f"HTTP {response.status_code}")
        if response.status_code == 401:
            if _refresh_token():
                return 0
            _mark_retry(event_id)
            return 30
        if response.status_code == 403 and result.get("code") == "ACCOUNT_SUSPENDED":
            config.AGENT_SUSPENDED = True
            print("[ACCESS] This employee account is suspended. Monitoring will stop; queued events remain on this device.")
            return 30
        if response.status_code in (408, 425, 429) or response.status_code >= 500:
            _mark_retry(event_id)
            _set_connection_state(False, message)
            return min(300, 2 ** min(attempts + 1, 8))

        _mark_rejected(event_id, payload, f"HTTP {response.status_code}: {message}")
        print(f"[REJECTED] Backend rejected activity {event_id[:8]} ({response.status_code}): {message}. Kept in the local rejected-event log.")
        return 0.05
    except requests.RequestException as error:
        _mark_retry(event_id)
        _set_connection_state(False, str(error))
        return min(300, 2 ** min(attempts + 1, 8))
    except (sqlite3.Error, ValueError, TypeError) as error:
        print(f"[AGENT ERROR] Could not deliver queued activity {event_id[:8]}: {error}")
        return 30


def _delivery_loop():
    while not _stop_event.is_set():
        if config.AGENT_SUSPENDED or not config.AGENT_USER_ID:
            _wake_event.wait(5)
            _wake_event.clear()
            continue
        if not config.AGENT_TOKEN:
            global _waiting_for_auth_logged
            if not _waiting_for_auth_logged:
                print("[AUTH] No current session; checking saved employee credentials while new events remain local.")
                _waiting_for_auth_logged = True
            _refresh_token()
            _wake_event.wait(30)
            _wake_event.clear()
            continue
        try:
            row = _next_event()
        except (sqlite3.Error, OSError) as error:
            print(f"[AGENT ERROR] Local activity queue is unavailable: {error}")
            _stop_event.wait(10)
            continue
        if not row:
            _wake_event.wait(2)
            _wake_event.clear()
            continue
        event_id, payload, attempts = row
        delay = _deliver_one(event_id, payload, attempts)
        _stop_event.wait(delay)


def start_delivery_worker():
    global _worker
    _stop_event.clear()
    with _db_lock, _database():
        pass
    if _worker is None or not _worker.is_alive():
        _worker = threading.Thread(target=_delivery_loop, name="InsideXActivityDelivery", daemon=True)
        _worker.start()
    counts = queue_depth()
    if counts.get("pending"):
        print(f"[QUEUE] Resuming delivery of {counts['pending']} locally buffered event(s).")


def stop_delivery_worker(timeout=3):
    _stop_event.set()
    _wake_event.set()
    if _worker and _worker.is_alive():
        _worker.join(timeout=timeout)


def clear_rejected_events():
    with _db_lock, _database() as connection:
        if not config.AGENT_USER_ID:
            return 0
        result = connection.execute("DELETE FROM rejected_events WHERE owner_id = ?", (config.AGENT_USER_ID,))
        return result.rowcount


def send_heartbeat():
    if not config.AGENT_TOKEN:
        return False
    try:
        response = requests.post(
            f"{config.API_BASE_URL}/devices/heartbeat",
            json={"deviceId": config.DEVICE_ID, "deviceName": config.DEVICE_NAME,
                  "operatingSystem": config.OPERATING_SYSTEM},
            headers={"Authorization": f"Bearer {config.AGENT_TOKEN}"},
            timeout=(5, 10),
        )
        if response.ok:
            _set_connection_state(True)
            return True
        try:
            result = response.json()
        except ValueError:
            result = {}
        if not isinstance(result, dict):
            result = {}
        message = result.get("message", f"HTTP {response.status_code}")
        _set_connection_state(False, message)
        if response.status_code == 403 and result.get("code") == "ACCOUNT_SUSPENDED":
            config.AGENT_SUSPENDED = True
            print("[ACCESS] This employee account is suspended. Monitoring will stop.")
        elif response.status_code == 401:
            _refresh_token()
        return False
    except requests.RequestException as error:
        _set_connection_state(False, str(error))
        return False
