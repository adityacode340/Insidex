import os
import getpass
import platform
from pathlib import Path

API_BASE_URL = os.getenv("INSIDEX_API_URL", "http://localhost:5000/api").rstrip("/")
API_URL = f"{API_BASE_URL}/activities"
AGENT_TOKEN = os.getenv("INSIDEX_AGENT_TOKEN", "")
AGENT_USER_ID = os.getenv("INSIDEX_AGENT_USER_ID", "")
AGENT_SUSPENDED = False
DEVICE_ID = os.getenv("INSIDEX_DEVICE_ID", platform.node())
DEVICE_NAME = os.getenv("INSIDEX_DEVICE_NAME", platform.node())
USERNAME = os.getenv("INSIDEX_USERNAME", getpass.getuser())
OPERATING_SYSTEM = f"{platform.system()} {platform.release()}"
AGENT_EMAIL = ""
AGENT_PASSWORD = ""

if os.name == "nt" and os.getenv("LOCALAPPDATA"):
    DATA_DIR = Path(os.environ["LOCALAPPDATA"]) / "InsideX"
else:
    DATA_DIR = Path.home() / ".insidex"
OUTBOX_PATH = DATA_DIR / "agent-outbox.sqlite3"
LOG_PATH = DATA_DIR / "agent.log"

# Use the account's actual Windows Known Folder paths so Desktop/Documents/
# Downloads continue to work when Windows redirects them into OneDrive or a
# managed profile. Fall back to normal home-directory paths on other systems.
USER_HOME = Path.home()
KNOWN_FOLDERS = {
    "desktop": USER_HOME / "Desktop",
    "documents": USER_HOME / "Documents",
    "downloads": USER_HOME / "Downloads",
}

if os.name == "nt":
    try:
        import winreg

        shell_folders_key = r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders"
        registry_names = {
            "desktop": "Desktop",
            "documents": "Personal",
            "downloads": "{374DE290-123F-4565-9164-39C4925E467B}",
        }
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, shell_folders_key) as folder_key:
            for folder_name, registry_name in registry_names.items():
                try:
                    path_value, _ = winreg.QueryValueEx(folder_key, registry_name)
                    if path_value:
                        KNOWN_FOLDERS[folder_name] = Path(os.path.expandvars(path_value)).expanduser()
                except OSError:
                    continue
    except OSError:
        # Keep the standard per-user folder defaults when registry lookup fails.
        pass


def _configured_folder(variable_name, default_path):
    configured = os.getenv(variable_name, "").strip()
    folder = configured or str(default_path)
    return str(Path(os.path.expandvars(folder)).expanduser())


_default_folders = [
    _configured_folder("INSIDEX_MONITORED_FOLDER_1", KNOWN_FOLDERS["desktop"]),
    _configured_folder("INSIDEX_MONITORED_FOLDER_2", KNOWN_FOLDERS["documents"]),
    _configured_folder("INSIDEX_MONITORED_FOLDER_3", KNOWN_FOLDERS["downloads"]),
]
_extra_folders = [
    str(Path(os.path.expandvars(folder.strip())).expanduser())
    for folder in os.getenv("INSIDEX_EXTRA_MONITORED_FOLDERS", "").split(os.pathsep)
    if folder.strip()
]

# Keep the agent's watch list small and avoid registering the same folder twice.
MONITORED_FOLDERS = list(dict.fromkeys(
    os.path.normcase(os.path.abspath(folder))
    for folder in _default_folders + _extra_folders
))

def monitoring_policy():
    return {
        "folders": [
            {"path": folder, "exists": Path(folder).is_dir(), "readable": os.access(folder, os.R_OK)}
            for folder in MONITORED_FOLDERS
        ],
        "file_events": ["file_created", "file_modified", "file_deleted", "file_moved"],
        "process_events": ["application_started"],
        "session_events": ["user_login", "user_logout"],
        "device_events": ["device_connected", "device_disconnected"],
        "metadata_collected": ["file name and full path", "process name and process ID", "Windows username", "device name and operating system", "event time"],
        "content_collected": False,
    }
