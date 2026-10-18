import getpass
import time
import psutil
import requests

from api_client import send_activity, send_heartbeat
from file_monitor import start_file_monitor
from usb_monitor import USBMonitor
import config


def configure_agent_sign_in():
    if config.AGENT_TOKEN:
        return

    print("InsideX agent sign-in")
    entered_url = input(f"Backend API URL [{config.API_BASE_URL}]: ").strip()
    if entered_url:
        config.API_BASE_URL = entered_url.rstrip("/")
        config.API_URL = f"{config.API_BASE_URL}/activities"

    email = input("InsideX account email: ").strip()
    password = getpass.getpass("InsideX account password: ")
    try:
        response = requests.post(
            f"{config.API_BASE_URL}/auth/login",
            json={"email": email, "password": password},
            timeout=10,
        )
        result = response.json()
    except requests.exceptions.RequestException as error:
        raise SystemExit(f"Could not reach the InsideX backend: {error}") from error
    except ValueError as error:
        raise SystemExit("The backend returned an unreadable sign-in response.") from error

    if not response.ok or not result.get("token"):
        raise SystemExit(result.get("message", "InsideX sign-in failed."))

    config.AGENT_TOKEN = result["token"]
    print(f"Signed in as {result.get('user', {}).get('name', email)}. The agent token stays in memory for this run.")


def get_running_processes():

    processes = set()

    for process in psutil.process_iter(["pid", "name"]):

        try:

            pid = process.info["pid"]
            name = process.info["name"]

            if name:
                processes.add((pid, name))

        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue

    return processes


def get_logged_in_users():

    users = set()

    try:

        for user in psutil.users():
            users.add(user.name)

    except Exception as error:

        print(f"[-] Could not read logged-in users: {error}")

    return users


def main():

    configure_agent_sign_in()

    print("=" * 50)
    print("InsideX Windows Monitoring Agent")
    print("=" * 50)

    print("[*] Starting monitoring services...")

    # ==========================================
    # FILE MONITORING
    # ==========================================

    file_observer = start_file_monitor()

    # ==========================================
    # PROCESS MONITORING
    # ==========================================

    previous_processes = get_running_processes()
    last_process_event = {}

    # ==========================================
    # USER SESSION MONITORING
    # ==========================================

    previous_users = get_logged_in_users()

    print(f"[*] Current users: {previous_users}")

    # ==========================================
    # USB MONITORING
    # ==========================================

    usb_monitor = USBMonitor()
    usb_monitor.start()

    print("[+] InsideX monitoring agent is running.")
    print("[*] Press Ctrl+C to stop.")

    try:

        send_heartbeat()

        while not config.AGENT_SUSPENDED:

            time.sleep(5)
            send_heartbeat()
            if config.AGENT_SUSPENDED:
                print("[-] This InsideX account has been suspended. Stopping monitoring.")
                break

            # ==================================
            # PROCESS MONITORING
            # ==================================

            current_processes = get_running_processes()

            new_processes = (
                current_processes - previous_processes
            )

            for pid, name in new_processes:

                last_sent = last_process_event.get(name.lower(), 0)
                if time.monotonic() - last_sent < 20:
                    continue
                last_process_event[name.lower()] = time.monotonic()

                print(
                    f"[PROCESS STARTED] "
                    f"{name} (PID: {pid})"
                )

                send_activity(
                    "process",
                    "application_started",
                    {
                        "process_name": name,
                        "pid": pid
                    }
                )

            previous_processes = current_processes

            # ==================================
            # USER SESSION MONITORING
            # ==================================

            current_users = get_logged_in_users()

            # New login
            new_users = (
                current_users - previous_users
            )

            for username in new_users:

                print(
                    f"[LOGIN] User logged in: {username}"
                )

                send_activity(
                    "login",
                    "user_login",
                    {
                        "username": username
                    }
                )

            # Logout
            logged_out_users = (
                previous_users - current_users
            )

            for username in logged_out_users:

                print(
                    f"[LOGOUT] User logged out: {username}"
                )

                send_activity(
                    "logout",
                    "user_logout",
                    {
                        "username": username
                    }
                )

            previous_users = current_users

    except KeyboardInterrupt:
        print("\n[*] Stopping InsideX monitoring agent...")
    finally:
        file_observer.stop()
        file_observer.join()
        usb_monitor.stop()
        if config.AGENT_SUSPENDED:
            print("[+] Monitoring agent stopped because account access was suspended.")
        else:
            print("[+] Monitoring agent stopped.")


if __name__ == "__main__":
    main()
