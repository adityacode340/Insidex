# InsideX demonstration setup

InsideX has three parts: the Electron desktop console, the Node backend, and a Windows monitoring agent. The desktop app replaces opening the admin console in a browser. The backend remains a separate shared service so agents on other laptops can send their events to it. For a two-laptop demo, run the backend and desktop console on the admin laptop and the agent on the other. Both laptops need to be on the same trusted network, and the backend laptop needs internet access to MongoDB Atlas.

## Run the desktop application

Start the backend on the computer hosting MongoDB access (see the backend setup below). From `frontend`, run the desktop app in development mode:

```powershell
npm run desktop:install
npm run desktop:dev
```

`desktop:install` installs the project dependencies and downloads the Electron runtime once. It requires an internet connection. If setup was interrupted earlier, run it again before launching the desktop app.

To create a Windows installer, run this from `frontend`:

```powershell
npm run desktop:dist
```

The installer is written to `frontend/release`. Install and open InsideX, then enter the backend URL on the login page. Use `http://localhost:5000/api` when the backend is on the same computer, or `http://<backend-laptop-ip>:5000/api` when it is on another computer. The backend laptop's local address can be found with `ipconfig`. Save the same URL under **Settings → Backend connection** if it changes later.

The desktop installer packages the console only. Keep the backend running separately on the server laptop; do not put its `.env` secrets in the desktop installer. The monitoring agent continues to send data directly to that backend URL.

## 1. Start the backend laptop

In `backend/.env`, set a working MongoDB Atlas connection string, a private `JWT_SECRET` with at least 32 characters, and the admin account settings below. The backend creates the bootstrap admin if it does not already exist. On later starts it preserves the stored password instead of resetting it. Keep `.env` private; use a strong admin password, especially when creating a fresh database.

```dotenv
ADMIN_NAME=InsideX Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-long-private-password
```

The API accepts requests from the packaged Electron console and local development origins. Set `CORS_ORIGINS` to a comma-separated list of trusted web origins only if you intentionally host the console in a browser. The backend starts listening only after MongoDB and the bootstrap admin setup are ready; `/api/health` reports whether the database is ready.

The Atlas network access list must allow the backend laptop's public IP. If Node's system DNS cannot resolve Atlas SRV records, the backend retries that lookup using `MONGODB_DNS_SERVERS` (defaults to `8.8.8.8,1.1.1.1`); set that variable to DNS resolvers reachable on your network if those are blocked.

Find the backend laptop's local IPv4 address with `ipconfig` (use its Wi-Fi/Ethernet IPv4 address, for example `192.168.1.20`). In a PowerShell window in `backend`, run:

```powershell
npm start
```

The backend listens on the network interfaces at port `5000`. If Windows Firewall blocks the demo, allow inbound TCP port 5000 on the trusted/private network. Do not expose this demo backend to the public internet.

## 2. Install and start the desktop console

On the admin laptop, run `frontend/release/InsideX Setup 1.0.0.exe` and finish the installer. Start **InsideX** from the desktop or Start menu. On the login page, set the backend address to `http://localhost:5000/api` if the backend runs on this laptop, or `http://192.168.1.20:5000/api` if it runs on another laptop. Sign in as the admin; create an employee account for each monitored laptop from **Users**. Use that employee's credentials when setting up its monitoring agent.

The desktop app is the console for this release; keep the backend running separately. To run the desktop app from source instead, see `frontend/README.md`.

## 3. Install automatic monitoring on the second laptop

Copy the `monitoring-agent` folder to the second Windows laptop and install Python 3. In PowerShell opened in that folder, run the installer once:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-agent.ps1
```

The installer asks for the backend URL and the employee account created for this laptop. It stores the password encrypted for the current Windows account, registers a hidden Task Scheduler job, and starts the agent. From then on it starts at that Windows account's sign-in without manually running Python. The running agent refreshes its backend token without restarting collection. The saved credential is tied to this Windows user on this laptop; run the installer separately on each monitored laptop. Do not copy `agent-settings.json` to another laptop or Windows account.

The agent monitors the signed-in Windows account's Desktop, Documents, and Downloads folders, including redirected locations such as OneDrive. It records file names and paths but never reads file contents; it samples new process names/PIDs, approximate Windows session-list changes, and removable-drive volume changes. It does not capture keystrokes, screenshots, browser contents, or camera/microphone data. Override the three default folders with `INSIDEX_MONITORED_FOLDER_1`, `_2`, or `_3`; add selected extra folders using `INSIDEX_EXTRA_MONITORED_FOLDERS` separated by semicolons in Windows. See `monitoring-agent/README.md` for the full collection policy, local event queue, diagnostics, and limits.

The agent's rotating log and retry queue are stored under `%LOCALAPPDATA%\InsideX`. Run `status-agent.ps1` in the copied `monitoring-agent` folder to check agent status, configured folders, backend reachability, and queued/rejected event counts. If the backend is unavailable, an enrolled agent buffers events locally and syncs when it reconnects; during that outage the admin cannot see device status or apply new account suspensions until the agent reconnects. To remove automatic startup for the current Windows account, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall-agent.ps1`; it removes the saved sign-in and asks whether to delete local events and logs.

Install and run the agent separately on each employee laptop, while signed into the Windows account whose folders should be monitored. Each agent detects that laptop's computer name and that Windows account's known folders; it does not use the developer laptop's paths or monitor every account on the computer. The employee's InsideX sign-in determines which employee owns the submitted activity.

The Devices page should show the second computer as online within about 15 seconds. Create, rename, or delete a small file in a monitored folder, start an application, or connect a removable USB drive to demonstrate events on the Activities page. Stop monitoring with Ctrl+C; the device becomes offline after two minutes without a check-in. Network failures buffer events on the laptop and retry delivery; the local queue is bound to its employee identity so events cannot be uploaded under another employee after reconfiguration.

## Employee sign-in

An administrator creates each employee account from the **Users** page. Employees use the same `/login` page with those credentials and are redirected to `/employee`. The employee dashboard is read-only and shows only that signed-in employee's activity totals, device check-ins, risk summary, and paginated activity history. The backend derives the employee identity from the verified token; it does not accept a user ID from the dashboard request. Admin pages and their APIs remain restricted to admin accounts.

Activity indicators are transparent rules, such as a removable device connection, file deletion, selected command shell launches, or a login outside configured hours. A removable-drive insertion creates a Medium review alert even though its 25 risk points alone do not reach the High threshold. Alerts and risk scores prioritize review; they do not prove misconduct. The risk score is a simple weighted score calculated over the recent seven-day window.

## Demo notes

- Open `/` to reach login. Choose **Admin** or **Employee** before entering credentials. The backend checks that the account role matches the selected type; admins go to `/admin` and employee accounts go to `/employee`. Admin console APIs require the signed-in admin token.
- Dashboard totals, activity charts, user risk, behavior comparisons, alerts, devices, incidents, and reports use MongoDB records. Risk scoring is transparent and rule based; the project does not currently have labeled training data for a real machine-learning model.
- Admin response flow: review an alert and choose **Open incident** to create a linked investigation. Update it to **Investigating**, add response notes in its timeline, and resolve it when finished. When resolving an alert, the admin can optionally reset future risk scoring for that employee; older events remain visible and auditable but no longer contribute to risk after the reset time. The reset is recorded in admin action history. Suspending or restoring the employee from the alert or incident is also recorded in that incident history. Resolving a linked incident resolves its alert; it does not delete monitoring records.
- The agent sends authenticated requests to the backend laptop's `/api/activities` endpoint. It first writes events to a local SQLite outbox and removes them only after backend acknowledgement. The backend verifies the login token and records the account, device, event type, details, and time in MongoDB. The agent checks in at `/api/devices/heartbeat` every 15 seconds. The admin console polls recent activities and device status, so events appear without a page reload.
- Event submissions are tied to the signed-in account; the agent cannot choose another account by editing its event payload.
- The agent checks in every 15 seconds. Repeated file watcher notifications for the same action and path inside five seconds are coalesced, as are repeated starts of the same process inside 20 seconds.
- The activities endpoint returns the newest 30 events by default; request up to 100 with `?limit=100`.
- This is a classroom demo setup. Agent and browser traffic use HTTP on the local network, so use a trusted network and do not expose the ports publicly.

## System workflow and progress

1. An admin signs in, provisions employee accounts, and reviews organization-wide devices, events, alerts, and reports.
2. An employee signs in with the provisioned account and can review only their own monitoring summary and event history.
3. The monitoring agent signs in as that employee, checks in its device, and submits events. The backend associates each event with the account in its signed token.
4. The backend stores events and device check-ins in MongoDB, removes short-window duplicate submissions, calculates rule-based risk, and serves role-scoped dashboard data.

The project currently has the classroom MVP workflow: role-based login, employee provisioning, network-capable Windows agent, account-scoped event ingestion, admin pages, and the personal employee dashboard. The next progress steps are to verify this workflow with separate admin and employee accounts, improve event collection and review controls, then harden deployment with HTTPS, device enrollment/revocation, retention settings, and a proper agent installer/service. Machine-learning detection would require labeled training data and evaluation before it should replace the current explainable rules.
