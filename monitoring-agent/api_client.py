import requests
import uuid
import config


def send_activity(activity_type, action, details):
    data = {
        "deviceId": config.DEVICE_ID,
        "deviceName": config.DEVICE_NAME,
        "operatingSystem": config.OPERATING_SYSTEM,
        "username": config.USERNAME,
        "activityType": activity_type,
        "action": action,
        "details": details,
        "eventId": str(uuid.uuid4())
    }

    try:
        response = requests.post(
            config.API_URL,
            json=data,
            headers={"Authorization": f"Bearer {config.AGENT_TOKEN}"},
            timeout=5
        )

        if response.status_code == 201:
            print("[+] Activity sent successfully")
        else:
            print(
                f"[-] Server returned {response.status_code}: "
                f"{response.text}"
            )
            try:
                if response.status_code == 403 and response.json().get("code") == "ACCOUNT_SUSPENDED":
                    config.AGENT_SUSPENDED = True
            except ValueError:
                pass

    except requests.exceptions.RequestException as error:
        print(f"[-] Could not connect to InsideX backend: {error}")


def send_heartbeat():
    try:
        response = requests.post(
            f"{config.API_BASE_URL}/devices/heartbeat",
            json={"deviceId": config.DEVICE_ID, "deviceName": config.DEVICE_NAME,
                  "operatingSystem": config.OPERATING_SYSTEM},
            headers={"Authorization": f"Bearer {config.AGENT_TOKEN}"},
            timeout=5,
        )
        if not response.ok:
            print(f"[-] Device check-in failed ({response.status_code}): {response.text}")
            try:
                if response.status_code == 403 and response.json().get("code") == "ACCOUNT_SUSPENDED":
                    config.AGENT_SUSPENDED = True
            except ValueError:
                pass
    except requests.exceptions.RequestException as error:
        print(f"[-] Could not check in with InsideX backend: {error}")
