import os
import getpass
import platform
from pathlib import Path

API_BASE_URL = os.getenv("INSIDEX_API_URL", "http://localhost:5000/api").rstrip("/")
API_URL = f"{API_BASE_URL}/activities"
AGENT_TOKEN = os.getenv("INSIDEX_AGENT_TOKEN", "")
DEVICE_ID = os.getenv("INSIDEX_DEVICE_ID", platform.node())
DEVICE_NAME = os.getenv("INSIDEX_DEVICE_NAME", platform.node())
USERNAME = os.getenv("INSIDEX_USERNAME", getpass.getuser())
OPERATING_SYSTEM = f"{platform.system()} {platform.release()}"

# Folders monitored by InsideX
USER_HOME = Path.home()
MONITORED_FOLDERS = [
    os.getenv("INSIDEX_MONITORED_FOLDER_1", str(USER_HOME / "Desktop")),
    os.getenv("INSIDEX_MONITORED_FOLDER_2", str(USER_HOME / "Documents")),
    os.getenv("INSIDEX_MONITORED_FOLDER_3", str(USER_HOME / "Downloads")),
]
