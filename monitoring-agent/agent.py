import argparse
import getpass
import json
import logging
import os
import sys
import time
from logging.handlers import RotatingFileHandler

import psutil
import requests

import config
from api_client import clear_rejected_events, queue_depth, send_activity, send_heartbeat, start_delivery_worker, stop_delivery_worker
from file_monitor import start_file_monitor
from usb_monitor import USBMonitor

_instance_lock_handle = None


class _LogTee:
    def __init__(self, original, level):
        self.original = original
        self.level = level

    def write(self, message):
        if message.strip():
            logging.getLogger("insidex.agent").log(self.level, message.strip())
        try:
            self.original.write(message)
        except (OSError, ValueError):
            pass
        return len(message)

    def flush(self):
        try:
            self.original.flush()
        except (OSError, ValueError):
            pass


def configure_logging():
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(config.LOG_PATH, maxBytes=2 * 1024 * 1024, backupCount=5, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    logger = logging.getLogger("insidex.agent")
    logger.setLevel(logging.INFO)
    logger.addHandler(handler)
    logger.propagate = False
    sys.stdout = _LogTee(sys.stdout, logging.INFO)
    sys.stderr = _LogTee(sys.stderr, logging.ERROR)


def acquire_instance_lock():
    global _instance_lock_handle
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    _instance_lock_handle = open(config.DATA_DIR / "agent.lock", "a+")
    _instance_lock_handle.seek(0, os.SEEK_END)
    if _instance_lock_handle.tell() == 0:
        _instance_lock_handle.write(" ")
        _instance_lock_handle.flush()
    _instance_lock_handle.seek(0)
    try:
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(_instance_lock_handle.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(_instance_lock_handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except (OSError, BlockingIOError) as error:
        _instance_lock_handle.close()
        _instance_lock_handle = None
        print("InsideX agent is already running for this Windows account. Check it with status-agent.ps1.")
        raise SystemExit(75) from error


def configure_agent_sign_in():
    if config.AGENT_TOKEN and config.AGENT_USER_ID:
        return
    if config.AGENT_TOKEN and not config.AGENT_USER_ID:
        raise SystemExit("An agent token was supplied without its employee account ID. Use install-agent.ps1 or start-agent.ps1 so queued events stay bound to the right employee.")
    if os.getenv("INSIDEX_AUTO_START") == "1" and config.AGENT_USER_ID:
        print("[AUTH] Backend sign-in is temporarily unavailable. The enrolled agent will collect within its disclosed scope and buffer events locally until it can authenticate.")
        return

    print("InsideX agent sign-in")
    entered_url = input(f"Backend API URL [{config.API_BASE_URL}]: ").strip()
    if entered_url:
        config.API_BASE_URL = entered_url.rstrip("/")
    if not config.API_BASE_URL.endswith("/api"):
        config.API_BASE_URL += "/api"
    if not config.API_BASE_URL.startswith(("http://", "https://")):
        raise SystemExit("Backend URL must begin with http:// or https:// and end with /api.")
    config.API_URL = f"{config.API_BASE_URL}/activities"

    email = input("InsideX employee account email: ").strip()
    password = getpass.getpass("InsideX employee account password: ")
    try:
        response = requests.post(
            f"{config.API_BASE_URL}/auth/login",
            json={"email": email, "password": password, "role": "employee"},
            timeout=15,
        )
        result = response.json()
    except requests.exceptions.RequestException as error:
        raise SystemExit(f"Could not reach the InsideX backend: {error}") from error
    except ValueError as error:
        raise SystemExit("The backend returned an unreadable sign-in response.") from error

    if not isinstance(result, dict):
        raise SystemExit("The backend returned an unexpected sign-in response.")
    if not response.ok or not result.get("token"):
        raise SystemExit(result.get("message", "InsideX sign-in failed."))
    if not isinstance(result.get("user"), dict) or result["user"].get("role") != "employee":
        raise SystemExit("Monitoring agents must sign in using an employee account.")

    config.AGENT_TOKEN = result["token"]
    config.AGENT_USER_ID = str(result["user"].get("id", ""))
    config.AGENT_EMAIL = email
    config.AGENT_PASSWORD = password
    try:
        config.DATA_DIR.mkdir(parents=True, exist_ok=True)
        identity = {"apiBase": config.API_BASE_URL, "email": email, "employeeId": config.AGENT_USER_ID,
                    "deviceId": config.DEVICE_ID, "deviceName": config.DEVICE_NAME, "windowsUser": config.USERNAME}
        (config.DATA_DIR / "agent-identity.json").write_text(json.dumps(identity, indent=2), encoding="utf-8")
    except OSError as error:
        print(f"[MONITORING WARNING] Could not save non-secret account identity for queue diagnostics: {error}")
    print(f"Signed in as {result.get('user', {}).get('name', email)}. Credentials stay in memory for this run.")


def get_running_processes():
    processes = set()
    try:
        for process in psutil.process_iter(["pid", "name"]):
            try:
                pid = process.info["pid"]
                name = process.info["name"]
                if name:
                    processes.add((pid, name))
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                continue
    except (psutil.Error, OSError) as error:
        print(f"[MONITORING WARNING] Could not enumerate running applications: {error}")
        return None
    return processes


_last_session_warning = ""


def get_logged_in_users():
    global _last_session_warning
    try:
        users = {user.name for user in psutil.users() if user.name}
        _last_session_warning = ""
        return users
    except (psutil.Error, OSError) as error:
        message = str(error)
        if message != _last_session_warning:
            print(f"[MONITORING WARNING] Windows session polling is unavailable: {message}")
            _last_session_warning = message
        return None


def print_policy():
    policy = config.monitoring_policy()
    print("\nInsideX monitoring disclosure")
    print(f"Device: {config.DEVICE_NAME} ({config.OPERATING_SYSTEM})")
    print(f"Signed-in Windows account: {config.USERNAME}")
    print("Backend: " + config.API_BASE_URL)
    print("\nSelected folders (recursive):")
    for folder in policy["folders"]:
        status = "available" if folder["exists"] and folder["readable"] else "missing or unreadable"
        print(f"  - {folder['path']} [{status}]")
    print("\nCollected event categories:")
    print("  - File create, modify, delete, and move events: file name and full path only; file contents are not read.")
    print("  - Newly observed application processes: process name and process ID; command lines are not collected.")
    print("  - Windows logged-in account-set changes, detected by polling; times are approximate observation times.")
    print("  - Windows-classified removable drive arrival/removal events and drive letters; contents and serial numbers are not read.")
    print("\nNot collected: keystrokes, screenshots, webcam or microphone data, browser page contents, or file contents.")
    print(f"Local retry queue: {config.OUTBOX_PATH}")


def confirm_monitoring_disclosure():
    if os.getenv("INSIDEX_MONITORING_ACKNOWLEDGED") == "1":
        return
    print_policy()
    answer = input("Confirm the monitored employee has been informed and has authorized this monitoring [Y/N]: ").strip()
    if answer.lower() not in ("y", "yes"):
        raise SystemExit("Monitoring cancelled. Do not start the agent until the employee has been informed and authorized it.")


def load_saved_settings():
    for settings_path in (config.DATA_DIR / "agent-settings.json", config.DATA_DIR / "agent-identity.json"):
        if not settings_path.exists():
            continue
        try:
            settings = json.loads(settings_path.read_text(encoding="utf-8-sig"))
            config.API_BASE_URL = settings.get("apiBase", config.API_BASE_URL).rstrip("/")
            config.API_URL = f"{config.API_BASE_URL}/activities"
            config.AGENT_USER_ID = str(settings.get("employeeId", config.AGENT_USER_ID))
            config.DEVICE_ID = settings.get("deviceId", config.DEVICE_ID)
            config.DEVICE_NAME = settings.get("deviceName", config.DEVICE_NAME)
            config.USERNAME = settings.get("windowsUser", config.USERNAME)
            return settings.get("email", "not available")
        except (OSError, ValueError):
            return "settings file could not be read"
    return "not available"


def show_status():
    account = load_saved_settings()

    print_policy()
    print(f"Configured InsideX account: {account}")
    try:
        response = requests.get(f"{config.API_BASE_URL}/health", timeout=5)
        print(f"Backend health: {'reachable' if response.ok else f'HTTP {response.status_code}'}")
    except requests.RequestException as error:
        print(f"Backend health: unreachable ({error})")
    counts = queue_depth()
    if counts.get("error"):
        print(f"Local event queue: unavailable ({counts['error']})")
    print(f"Pending locally buffered events: {counts.get('pending', 'unknown')}")
    if counts.get("other_account"):
        print(f"Events held for a different InsideX account (never sent as this employee): {counts['other_account']}")
    if counts.get("unassigned"):
        print(f"Events without a verified account owner (not sent): {counts['unassigned']}")
    print(f"Backend-rejected events retained locally: {counts.get('rejected', 'unknown')}")
    if counts.get("other_rejected"):
        print(f"Rejected events held for a different InsideX account: {counts['other_rejected']}")
    for rejected_at, reason in counts.get("recent_rejections", []):
        print(f"  - {rejected_at}: {reason}")
    print(f"Agent log: {config.LOG_PATH} (rotates at 2 MB; keeps five previous files)")


def main():
    parser = argparse.ArgumentParser(description="InsideX employee monitoring agent")
    parser.add_argument("--status", action="store_true", help="Show configured monitoring scope, backend reachability, and local queue status")
    parser.add_argument("--policy", action="store_true", help="Show collected data categories and monitored folders")
    parser.add_argument("--clear-rejected", action="store_true", help="Ask before deleting events permanently rejected by the backend")
    args = parser.parse_args()
    if args.clear_rejected:
        load_saved_settings()
        count = queue_depth().get("rejected", 0)
        if not count:
            print("There are no backend-rejected events to clear.")
            return
        if input(f"Permanently delete {count} backend-rejected local event(s)? Type DELETE to confirm: ").strip() != "DELETE":
            print("Cancelled; rejected events were kept.")
            return
        print(f"Deleted {clear_rejected_events()} backend-rejected local event(s).")
        return
    if args.status:
        show_status()
        return
    if args.policy:
        print_policy()
        return

    acquire_instance_lock()
    configure_logging()
    configure_agent_sign_in()
    confirm_monitoring_disclosure()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(line_buffering=True)
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(line_buffering=True)

    print("=" * 58)
    print("InsideX Windows Monitoring Agent")
    print("=" * 58)
    print_policy()
    start_delivery_worker()

    file_observer = start_file_monitor()
    last_file_monitor_check = time.monotonic()
    previous_processes = get_running_processes()
    if previous_processes is None:
        print("[MONITORING WARNING] Process events will be baselined after process enumeration recovers; no initial starts will be inferred.")
    last_process_event = {}
    previous_users = get_logged_in_users()
    print(f"[MONITORING] Current Windows sessions: {sorted(previous_users) if previous_users is not None else 'unavailable'}")

    usb_monitor = USBMonitor()
    usb_monitor.start()
    last_usb_monitor_check = time.monotonic()
    send_activity("system", "agent_started", {"message": "Monitoring agent started", "device": config.DEVICE_NAME})
    print("[STATUS] Agent is running. Use Ctrl+C to stop; use --status for diagnostics.")

    last_heartbeat = 0
    try:
        while not config.AGENT_SUSPENDED:
            time.sleep(5)
            now = time.monotonic()
            # Watchdog can stop after a drive disconnects, and folders may become
            # available after sign-in (for example, OneDrive starting later).
            # Rebuild the observer periodically so both cases recover by themselves.
            if now - last_file_monitor_check >= 30:
                last_file_monitor_check = now
                watched = getattr(file_observer, "insidex_watched_folders", ()) if file_observer else ()
                watched_available = bool(watched) and all(os.path.isdir(path) and os.access(path, os.R_OK) for path in watched)
                if file_observer is None or not file_observer.is_alive() or not watched_available:
                    print("[MONITORING] File watcher needs recovery; refreshing selected folder watches.")
                    if file_observer is not None:
                        try:
                            file_observer.stop()
                            file_observer.join(timeout=5)
                        except (RuntimeError, OSError) as error:
                            print(f"[MONITORING WARNING] Could not stop previous file watcher cleanly: {error}")
                    try:
                        file_observer = start_file_monitor()
                    except Exception as error:
                        file_observer = None
                        print(f"[MONITORING WARNING] File watcher restart failed and will be retried: {error}")
            if now - last_usb_monitor_check >= 30:
                last_usb_monitor_check = now
                if os.name == "nt" and not usb_monitor.is_running:
                    print("[MONITORING WARNING] USB listener is not running; retrying its startup.")
                    usb_monitor.start()
            if now - last_heartbeat >= 15:
                send_heartbeat()
                last_heartbeat = now
            if config.AGENT_SUSPENDED:
                print("[ACCESS] Monitoring stopped because the InsideX account was suspended.")
                break

            current_processes = get_running_processes()
            if current_processes is not None:
                newly_observed = current_processes - previous_processes if previous_processes is not None else set()
                for pid, name in newly_observed:
                    last_sent = last_process_event.get(name.lower(), 0)
                    if now - last_sent < 20:
                        continue
                    last_process_event[name.lower()] = now
                    print(f"[PROCESS STARTED] {name} (PID: {pid})")
                    send_activity("process", "application_started", {"process_name": name, "pid": pid})
                previous_processes = current_processes

            current_users = get_logged_in_users()
            if current_users is not None and previous_users is not None:
                for username in current_users - previous_users:
                    print(f"[SESSION OBSERVED] User appeared in Windows session list: {username}")
                    send_activity("login", "user_login", {"username": username, "detection": "session polling; observed time"})
                for username in previous_users - current_users:
                    print(f"[SESSION OBSERVED] User disappeared from Windows session list: {username}")
                    send_activity("logout", "user_logout", {"username": username, "detection": "session polling; observed time"})
            if current_users is not None:
                previous_users = current_users

    except KeyboardInterrupt:
        print("\n[STATUS] Stopping InsideX monitoring agent…")
    finally:
        send_activity("system", "agent_stopped", {"message": "Monitoring agent stopped", "device": config.DEVICE_NAME})
        if file_observer is not None:
            try:
                file_observer.stop()
                file_observer.join(timeout=5)
            except (RuntimeError, OSError) as error:
                print(f"[MONITORING WARNING] File watcher shutdown was incomplete: {error}")
        usb_monitor.stop()
        deadline = time.monotonic() + 5
        while queue_depth().get("pending", 0) and time.monotonic() < deadline:
            time.sleep(0.2)
        stop_delivery_worker()
        counts = queue_depth()
        print(f"[STATUS] Monitoring stopped. {counts.get('pending', 0)} activity event(s) remain queued locally.")


if __name__ == "__main__":
    main()
