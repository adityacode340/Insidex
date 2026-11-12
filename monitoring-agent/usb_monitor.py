import ctypes
import os
import threading
import time

if os.name == "nt":
    import win32api
    import win32con
    import win32gui

    class _DeviceBroadcastHeader(ctypes.Structure):
        _fields_ = [("size", ctypes.c_uint32), ("device_type", ctypes.c_uint32), ("reserved", ctypes.c_uint32)]

    class _DeviceBroadcastVolume(ctypes.Structure):
        _fields_ = _DeviceBroadcastHeader._fields_ + [("unit_mask", ctypes.c_uint32), ("flags", ctypes.c_uint16)]

from api_client import send_activity


def drive_letters_from_mask(mask):
    """Return Windows drive letters represented by a GetLogicalDrives bit mask."""
    return {f"{chr(65 + index)}:" for index in range(26) if mask & (1 << index)}


class USBMonitor:
    POLL_INTERVAL_SECONDS = 2

    def __init__(self):
        self.thread = None
        self.running = False
        self.available = os.name == "nt"
        self.error = ""
        self.removable_drives = set()
        self.started_event = threading.Event()

    def _scan_removable_drives(self):
        try:
            mask = ctypes.windll.kernel32.GetLogicalDrives()
        except (AttributeError, OSError) as error:
            self.error = f"Could not list Windows drives: {error}"
            return None

        drives = set()
        for drive in drive_letters_from_mask(mask):
            try:
                if self._is_removable_drive(drive):
                    drives.add(drive)
            except (AttributeError, OSError) as error:
                self.error = f"Could not identify drive {drive}: {error}"
        return drives

    def start(self):
        if os.name != "nt":
            self.available = False
            print("[MONITORING WARNING] USB event monitoring is available only on Windows.")
            return
        if self.thread and self.thread.is_alive():
            return

        # Reset listener health so the agent can recover if Windows or pywin32
        # transiently stopped the notification thread.
        self.available = True
        self.error = ""
        self.started_event.clear()
        self.running = True
        self.removable_drives = self._scan_removable_drives() or set()
        self.thread = threading.Thread(target=self._monitor, name="InsideXUSBMonitor", daemon=True)
        self.thread.start()
        if self.started_event.wait(timeout=3) and self.available:
            print("[MONITORING] Removable-drive notifications and 2-second drive polling are active.")
        else:
            print(f"[MONITORING WARNING] Removable-drive monitoring is unavailable: {self.error or 'Windows notification window did not initialize'}")

    def stop(self):
        self.running = False
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=3)

    @property
    def is_running(self):
        return bool(self.available and self.running and self.thread and self.thread.is_alive())

    @staticmethod
    def _is_removable_drive(letter):
        return ctypes.windll.kernel32.GetDriveTypeW(f"{letter}\\") == 2

    def _report_arrival(self, drives, source):
        newly_seen = set(drives) - self.removable_drives
        if not newly_seen:
            return
        self.removable_drives.update(newly_seen)
        letters = sorted(newly_seen)
        print(f"[REMOVABLE DRIVE CONNECTED] {', '.join(letters)} (detected by {source})")
        send_activity("usb", "device_connected", {
            "message": "Windows classified this newly mounted drive as removable; contents and serials are not read",
            "drive_letters": letters,
            "detection": source,
        })

    def _report_removal(self, drives, source):
        removed = self.removable_drives - set(drives)
        if not removed:
            return
        self.removable_drives.difference_update(removed)
        letters = sorted(removed)
        print(f"[REMOVABLE DRIVE DISCONNECTED] {', '.join(letters)} (detected by {source})")
        send_activity("usb", "device_disconnected", {
            "message": "Windows reported removal of a previously observed removable drive; contents and serials are not read",
            "drive_letters": letters,
            "detection": source,
        })

    def _handle_device_change(self, hwnd, msg, wparam, lparam):
        if msg != win32con.WM_DEVICECHANGE or not lparam:
            return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)
        try:
            header = ctypes.cast(lparam, ctypes.POINTER(_DeviceBroadcastHeader)).contents
            if header.device_type != getattr(win32con, "DBT_DEVTYP_VOLUME", 2):
                return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)
            volume = ctypes.cast(lparam, ctypes.POINTER(_DeviceBroadcastVolume)).contents
            changed = drive_letters_from_mask(volume.unit_mask)
            if wparam == win32con.DBT_DEVICEARRIVAL:
                # GetDriveTypeW can report DRIVE_NO_ROOT_DIR briefly while Windows
                # assigns the mount point; the periodic scan below retries it.
                detected = {drive for drive in changed if self._is_removable_drive(drive)}
                self._report_arrival(detected, "Windows device notification")
            elif wparam == win32con.DBT_DEVICEREMOVECOMPLETE:
                self._report_removal(self.removable_drives - changed, "Windows device notification")
        except Exception as error:
            print(f"[MONITORING WARNING] Could not process a Windows drive notification: {error}")
        return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)

    def _monitor(self):
        class WindowClass:
            def __init__(self, owner):
                self.owner = owner
                self.hinst = win32api.GetModuleHandle(None)
                self.class_name = "InsideXUSBMonitor"
                window_class = win32gui.WNDCLASS()
                window_class.hInstance = self.hinst
                window_class.lpszClassName = self.class_name
                window_class.lpfnWndProc = owner._handle_device_change
                win32gui.RegisterClass(window_class)
                self.hwnd = win32gui.CreateWindow(
                    self.class_name, "InsideX USB Monitor", 0,
                    0, 0, 0, 0, 0, 0, self.hinst, None,
                )

        monitor = None
        try:
            monitor = WindowClass(self)
            self.started_event.set()
            next_scan = time.monotonic()
            while self.running:
                win32gui.PumpWaitingMessages()
                now = time.monotonic()
                if now >= next_scan:
                    current = self._scan_removable_drives()
                    if current is not None:
                        self._report_arrival(current, "2-second Windows drive scan")
                        self._report_removal(current, "2-second Windows drive scan")
                    next_scan = now + self.POLL_INTERVAL_SECONDS
                time.sleep(0.1)
        except Exception as error:
            self.error = str(error)
            self.available = False
            self.running = False
            self.started_event.set()
            print(f"[MONITORING WARNING] USB monitoring stopped: {error}")
        finally:
            if monitor is not None:
                try:
                    win32gui.DestroyWindow(monitor.hwnd)
                    win32gui.UnregisterClass(monitor.class_name, monitor.hinst)
                except Exception:
                    pass
