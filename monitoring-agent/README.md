# InsideX Windows Monitoring Agent

The agent runs for one Windows user and sends activity to the shared InsideX backend using that employee's account. It is designed for transparent classroom demonstrations and should only be installed after the monitored employee has been informed and authorized it.

## What the agent collects

- **Files:** create, modify, delete, and move notifications below the selected folders. It sends the file name and full path; it never opens or uploads file contents.
- **Applications:** newly observed process names and process IDs, sampled about every five seconds. It does not collect command lines, window titles, or application contents.
- **Windows sessions:** changes in the set of usernames reported by `psutil.users()`. These are approximate observation times from polling, not authoritative Windows sign-in/sign-out timestamps. Some Windows configurations may not expose the session list.
- **Removable drives:** Windows volume-arrival/removal notices plus a two-second scan of mounted drive letters classified as removable. The listener retries automatically if its Windows message loop stops. It does not read file contents or device serial numbers. Some external storage devices may be classified by Windows as fixed disks and therefore not appear in this event stream.
- **Device check-in:** device name, operating system, account, and last-seen time so the admin can see whether the agent is connected.

It does **not** collect keystrokes, screenshots, browser page contents, webcam or microphone data, clipboard contents, or file contents. Collection is limited to the configured folders and the event types listed above; it is not a complete record of everything done on the laptop.

## Install automatic startup

Sign in to the Windows account whose folders should be monitored, copy this folder onto that laptop, install Python 3, then run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-agent.ps1
```

The setup checks the backend health endpoint, prints the monitoring policy and asks you to confirm the employee has been informed. It signs in with an InsideX employee account, stores the password protected by Windows DPAPI for the current Windows account, registers a Task Scheduler entry at that account's sign-in, and starts it. Install separately for each laptop and Windows account. Do not copy the settings file to another laptop or Windows account.

The hidden background task can be inspected with **Task Scheduler → Task Scheduler Library → InsideX Monitoring Agent**. From this folder, use `status-agent.ps1` to view task state, backend reachability, monitored paths, queue depth, rejected-event messages, and recent launcher logs. No token or password is displayed by that status command.

The agent uses a per-Windows-account process lock, so starting it manually while the scheduled copy is running will not start a second collector or duplicate the same observations.

To remove automatic startup, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall-agent.ps1
```

Uninstall removes the saved sign-in and scheduled task, then asks whether to permanently delete the local activity buffer and logs. If you keep them, they remain on this Windows account's device and pending events can only resume for the same InsideX employee identity. Manual sign-in saves only the non-secret employee ID and backend address for queue ownership and diagnostics; it does not save the password or token. The SQLite activity buffer relies on the Windows profile's normal file permissions and is not separately encrypted; it contains event metadata and full paths.

## Run manually

After installing the requirements once, use `python agent.py`. The agent prompts for the backend URL and employee credentials; the password and token remain in memory for that run. Manual sign-in can refresh its token while it remains running. `start-agent.ps1` is an interactive helper that checks the backend and signs in before launching Python.

View the collection policy without starting monitoring:

```powershell
python agent.py --policy
```

View the installed status and buffered events:

```powershell
python agent.py --status
```

Permanently clear backend-rejected local events after reviewing the reasons:

```powershell
python agent.py --clear-rejected
```

## Collection folders

By default, the agent watches this Windows account's Desktop, Documents, and Downloads known folders recursively. Redirected locations such as OneDrive are resolved from the Windows user-folder registry. Generated or high-churn folders such as `.git`, `node_modules`, virtual environments, build output, and common caches are skipped to keep the activity feed useful. Missing or unreadable locations are reported at startup and do not stop the other monitors.

Override a default using `INSIDEX_MONITORED_FOLDER_1`, `_2`, or `_3`. Add selected folders with `INSIDEX_EXTRA_MONITORED_FOLDERS`, separated by semicolons in Windows. These are environment variables for the Windows account running the agent; inspect the resulting paths with `python agent.py --policy` before starting.

## Delivery and local data

Events are first stored in a SQLite outbox under `%LOCALAPPDATA%\InsideX\agent-outbox.sqlite3` and removed from the pending queue only after the backend confirms them. Network/server failures retry with increasing delays. If the agent or computer stops unexpectedly, queued events resume on the next run. Each queued event has a stable ID, so retries do not create duplicate backend records. Permanent backend validation errors are moved to a local rejected-event table and shown by `--status`; they are not silently retried forever. Events are bound locally to the employee account ID and never uploaded as a different employee after account changes.

The buffer contains the same metadata as submitted events, including full monitored file paths. It is stored under the current Windows profile. Logs are in `%LOCALAPPDATA%\InsideX\agent.log` and rotate at 2 MB, keeping five previous files. The launcher has a separate small log. No event buffer or log contains file contents or passwords.

The agent checks in about every 15 seconds; the admin device view may take up to two minutes to mark a stopped device offline. It renews its one-day backend token inside the running process using the credential protected by Windows DPAPI, so renewal does not restart monitoring. If Windows starts the agent while the backend is unavailable, an already-enrolled agent continues the disclosed local collection and buffers events, then authenticates and syncs when the backend returns. While disconnected it cannot report device status or learn about an admin suspension; that control is enforced as soon as the backend is reachable. Use a trusted local network for the demo; configure HTTPS before any wider deployment.
