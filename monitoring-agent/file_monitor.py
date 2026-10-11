import os
import time

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

import config
from api_client import send_activity


class FileActivityHandler(FileSystemEventHandler):

    def __init__(self):
        self.last_event = {}

    def _send_once(self, action, file_path, details):
        key = (action, os.path.normcase(file_path))
        now = time.monotonic()
        if now - self.last_event.get(key, 0) < 5:
            return
        self.last_event[key] = now
        send_activity("file", action, details)

    def on_created(self, event):

        if event.is_directory:
            return

        file_path = os.path.abspath(event.src_path)

        print(f"[FILE CREATED] {file_path}")

        self._send_once("file_created", file_path, {
                "file_name": os.path.basename(file_path),
                "file_path": file_path
            })

    def on_modified(self, event):

        if event.is_directory:
            return

        file_path = os.path.abspath(event.src_path)

        print(f"[FILE MODIFIED] {file_path}")

        self._send_once("file_modified", file_path, {
                "file_name": os.path.basename(file_path),
                "file_path": file_path
            })

    def on_deleted(self, event):

        if event.is_directory:
            return

        file_path = os.path.abspath(event.src_path)

        print(f"[FILE DELETED] {file_path}")

        self._send_once("file_deleted", file_path, {
                "file_name": os.path.basename(file_path),
                "file_path": file_path
            })

    def on_moved(self, event):

        if event.is_directory:
            return

        old_path = os.path.abspath(event.src_path)
        new_path = os.path.abspath(event.dest_path)

        print(f"[FILE MOVED] {old_path} -> {new_path}")

        self._send_once("file_moved", new_path, {
                "old_path": old_path,
                "new_path": new_path,
                "file_name": os.path.basename(new_path)
            })


def start_file_monitor():

    observer = Observer()

    handler = FileActivityHandler()

    for folder in config.MONITORED_FOLDERS:

        if os.path.exists(folder):

            observer.schedule(
                handler,
                folder,
                recursive=True
            )

            print(f"[*] Monitoring folder: {folder}")

        else:

            print(f"[!] Folder does not exist: {folder}")

    observer.start()

    return observer
