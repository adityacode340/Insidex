import threading

import win32api
import win32con
import win32gui

from api_client import send_activity

class USBMonitor:

    def __init__(self):
        self.thread = None
        self.running = False

    def start(self):

        self.running = True

        self.thread = threading.Thread(
            target=self._monitor,
            daemon=True
        )

        self.thread.start()

        print("[+] USB device monitoring started.")

    def stop(self):
        self.running = False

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

                    if wparam == win32con.DBT_DEVICEARRIVAL:

                        print("[USB CONNECTED]")

                        send_activity(
                            "usb",
                            "device_connected",
                            {
                                "message":
                                "Removable device connected"
                            }
                        )

                    elif wparam == win32con.DBT_DEVICEREMOVECOMPLETE:

                        print("[USB DISCONNECTED]")

                        send_activity(
                            "usb",
                            "device_disconnected",
                            {
                                "message":
                                "Removable device disconnected"
                            }
                        )

                return win32gui.DefWindowProc(
                    hwnd,
                    msg,
                    wparam,
                    lparam
                )

        try:

            monitor = WindowClass(self)

            while self.running:

                win32gui.PumpWaitingMessages()

                import time
                time.sleep(0.1)

        except Exception as error:

            print(
                f"[-] USB monitoring error: {error}"
            )
