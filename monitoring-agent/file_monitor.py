import os
import time

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

import config
from api_client import send_activity


# These folders change frequently as applications build, install, and cache
# files. Monitoring them can bury useful employee activity in generated noise.
IGNORED_DIRECTORY_NAMES = {
    ".git",
    ".hg",
    ".svn",
    ".vscode",
    ".idea",
    ".venv",
    ".pytest_cache",
    ".mypy_cache",
    ".cache",
    "node_modules",
    "__pycache__",
    "venv",
    "dist",
    "build",
    "coverage",
}


class FileActivityHandler(FileSystemEventHandler):

    def __init__(self):
        self.last_event = {}

    @staticmethod
    def _is_ignored_path(file_path):
        normalized = os.path.normcase(os.path.abspath(file_path))
        parts = normalized.replace("\\", "/").split("/")
        return any(part in IGNORED_DIRECTORY_NAMES for part in parts)

    def _send_once(self, action, file_path, details):
        if self._is_ignored_path(file_path):
            return
        key = (action, os.path.normcase(file_path))
        now = time.monotonic()
        if len(self.last_event) > 5000:
            self.last_event = {item: timestamp for item, timestamp in self.last_event.items() if now - timestamp < 60}
        if now - self.last_event.get(key, 0) < 5:
            return
        self.last_event[key] = now
        send_activity("file", action, details)

    def on_created(self, event):

        if event.is_directory:
            return

        file_path = os.path.abspath(event.src_path)

        print(f"[FILE CREATED] {file_path} (name and path only; file contents are not read)")

        self._send_once("file_created", file_path, {
                "file_name": os.path.basename(file_path),
                "file_path": file_path
            })

    def on_modified(self, event):

        if event.is_directory:
            return

        file_path = os.path.abspath(event.src_path)

        print(f"[FILE MODIFIED] {file_path} (name and path only; file contents are not read)")

        self._send_once("file_modified", file_path, {
                "file_name": os.path.basename(file_path),
                "file_path": file_path
            })

    def on_deleted(self, event):

        if event.is_directory:
            return

        file_path = os.path.abspath(event.src_path)

        print(f"[FILE DELETED] {file_path} (name and path only; file contents are not read)")

        self._send_once("file_deleted", file_path, {
                "file_name": os.path.basename(file_path),
                "file_path": file_path
            })

    def on_moved(self, event):

        if event.is_directory:
            return

        old_path = os.path.abspath(event.src_path)
        new_path = os.path.abspath(event.dest_path)
        if self._is_ignored_path(old_path) or self._is_ignored_path(new_path):
            return

        print(f"[FILE MOVED] {old_path} -> {new_path} (name and paths only; file contents are not read)")

        self._send_once("file_moved", new_path, {
                "old_path": old_path,
                "new_path": new_path,
                "file_name": os.path.basename(new_path)
            })


def start_file_monitor():

    observer = Observer()

    handler = FileActivityHandler()

    watched = []
    for folder in config.MONITORED_FOLDERS:

        if os.path.isdir(folder) and os.access(folder, os.R_OK):

            try:
                observer.schedule(handler, folder, recursive=True)
                watched.append(folder)
                print(f"[MONITORING] File names and paths under: {folder}")
            except OSError as error:
                print(f"[MONITORING WARNING] Could not watch {folder}: {error}")

        else:

            print(f"[MONITORING WARNING] Folder is missing or unreadable: {folder}")

    observer.insidex_watched_folders = tuple(watched)
    if watched:
        observer.start()
    else:
        print("[MONITORING WARNING] No selected folders are currently available; file activity will not be collected.")
        observer.start()

    return observer
