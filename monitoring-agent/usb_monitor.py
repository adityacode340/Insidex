import os
import ctypes
import threading

if os.name == "nt":
    import win32api
    import win32con
    import win32gui

    class _DeviceBroadcastHeader(ctypes.Structure):
        _fields_ = [("size", ctypes.c_uint32), ("device_type", ctypes.c_uint32), ("reserved", ctypes.c_uint32)]

    class _DeviceBroadcastVolume(ctypes.Structure):
        _fields_ = _DeviceBroadcastHeader._fields_ + [("unit_mask", ctypes.c_uint32), ("flags", ctypes.c_uint16)]

from api_client import send_activity

class USBMonitor:

    def __init__(self):
        self.thread = None
        self.running = False
        self.available = os.name == "nt"
        self.error = ""
        self.removable_drives = set()
        self.started_event = threading.Event()

    def start(self):

        if not self.available:
            print("[MONITORING WARNING] USB event monitoring is available only on Windows.")
            return

        self.running = True
        if os.name == "nt":
            try:
                drive_mask = ctypes.windll.kernel32.GetLogicalDrives()
                self.removable_drives = {
                    f"{chr(65 + index)}:" for index in range(26)
                    if drive_mask & (1 << index) and self._is_removable_drive(f"{chr(65 + index)}:")
                }
            except (AttributeError, OSError):
                self.removable_drives = set()

        self.thread = threading.Thread(
            target=self._monitor,
            daemon=True
        )

        self.thread.start()
        if self.started_event.wait(timeout=3) and self.available:
            print("[MONITORING] Removable-drive notifications are active.")
        else:
            print(f"[MONITORING WARNING] Removable-drive notifications are unavailable: {self.error or 'Windows notification window did not initialize'}")

    def stop(self):
        self.running = False
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=3)

    @staticmethod
    def _is_removable_drive(letter):
        return ctypes.windll.kernel32.GetDriveTypeW(f"{letter}\\") == 2

    def _monitor(self):

        class WindowClass:

            def __init__(self, monitor):
                self.monitor = monitor

                self.hinst = win32api.GetModuleHandle(None)

                self.className = "InsideXUSBMonitor"

                wc = win32gui.WNDCLASS()

                wc.hInstance = self.hinst
                wc.lpszClassName = self.className
                wc.lpfnWndProc = self.window_proc

                win32gui.RegisterClass(wc)

                self.hwnd = win32gui.CreateWindow(
                    self.className,
                    "InsideX USB Monitor",
                    0,
                    0,
                    0,
                    0,
                    0,
                    0,
                    0,
                    self.hinst,
                    None
                )

            def window_proc(
                self,
                hwnd,
                msg,
                wparam,
                lparam
            ):

                if msg == win32con.WM_DEVICECHANGE:

                    if not lparam:
                        return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)
                    try:
                        event_header = ctypes.cast(lparam, ctypes.POINTER(_DeviceBroadcastHeader)).contents
                    except (ValueError, OSError):
                        return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)
                    if event_header.device_type != getattr(win32con, "DBT_DEVTYP_VOLUME", 2):
                        return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)
                    volume = ctypes.cast(lparam, ctypes.POINTER(_DeviceBroadcastVolume)).contents
                    changed_drives = {
                        f"{chr(65 + index)}:" for index in range(26)
                        if volume.unit_mask & (1 << index)
                    }

                    if wparam == win32con.DBT_DEVICEARRIVAL:
                        detected = {drive for drive in changed_drives if self._is_removable_drive(drive)}
                        removable = detected - self.removable_drives
                        self.removable_drives.update(detected)
                        if not removable:
                            return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)
                        print(f"[REMOVABLE DRIVE CONNECTED] {', '.join(sorted(removable))}")

                        send_activity(
                            "usb",
                            "device_connected",
                            {
                                "message": "Windows classified this newly mounted drive as removable; contents and serials are not read",
                                "drive_letters": sorted(removable),
                            }
                        )

                    elif wparam == win32con.DBT_DEVICEREMOVECOMPLETE:
                        removable = changed_drives.intersection(self.removable_drives)
                        self.removable_drives.difference_update(removable)
                        if not removable:
                            return win32gui.DefWindowProc(hwnd, msg, wparam, lparam)
                        print(f"[REMOVABLE DRIVE DISCONNECTED] {', '.join(sorted(removable))}")

                        send_activity(
                            "usb",
                            "device_disconnected",
                            {
                                "message": "Windows reported removal of a previously observed removable drive; contents and serials are not read",
                                "drive_letters": sorted(removable),
                            }
                        )

                return win32gui.DefWindowProc(
                    hwnd,
                    msg,
                    wparam,
                    lparam
                )

        monitor = None
        try:

            monitor = WindowClass(self)
            self.started_event.set()

            while self.running:

                win32gui.PumpWaitingMessages()

                import time
                time.sleep(0.1)

        except Exception as error:

            self.error = str(error)
            self.available = False
            self.running = False
            self.started_event.set()

            print(
                f"[MONITORING WARNING] USB monitoring could not start: {error}"
            )
        finally:
            if monitor is not None:
                try:
                    win32gui.DestroyWindow(monitor.hwnd)
                    win32gui.UnregisterClass(monitor.className, monitor.hinst)
                except win32gui.error:
                    pass
