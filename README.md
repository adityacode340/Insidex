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

In `backend/.env`, set a working MongoDB Atlas connection string, a long private `JWT_SECRET`, and the admin account settings below. The backend creates or refreshes this admin account when it connects to MongoDB, so the admin signs in directly without using a registration page. Keep `.env` private; the configured password is used again each time the backend starts.

```dotenv
ADMIN_NAME=InsideX Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-long-private-password
```

The Atlas network access list must allow the backend laptop's public IP.

Find the backend laptop's local IPv4 address with `ipconfig` (use its Wi-Fi/Ethernet IPv4 address, for example `192.168.1.20`). In a PowerShell window in `backend`, run:

```powershell
npm start
```

The backend listens on the network interfaces at port `5000`. If Windows Firewall blocks the demo, allow inbound TCP port 5000 on the trusted/private network. Do not expose this demo backend to the public internet.

## 2. Start the admin console

In another PowerShell window in `frontend`, replace the example address with the backend laptop's IPv4 address:

```powershell
$env:VITE_API_BASE_URL = "http://192.168.1.20:5000/api"
npm run dev -- --host 0.0.0.0
```

Open `http://localhost:5173` on the backend laptop. The landing page is the login screen; the admin is redirected to the admin dashboard after signing in. From **Users**, create an employee account for each monitored laptop and use that employee's credentials in its agent setup. This attributes the device and collected activity to that employee. To view the console on the second laptop too, allow inbound TCP port 5173 on the trusted/private network and open `http://192.168.1.20:5173` there.

## 3. Install automatic monitoring on the second laptop

Copy the `monitoring-agent` folder to the second Windows laptop and install Python 3. In PowerShell opened in that folder, run the installer once:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-agent.ps1
```

The installer asks for the backend URL and the employee account created for this laptop. It stores the password encrypted for the current Windows account, registers a hidden Task Scheduler job, and starts the agent. From then on it starts at that Windows account's sign-in without manually running Python. The launcher renews its one-day backend token by restarting the agent before the token expires. The saved credential is tied to this Windows user on this laptop; run the installer separately on each monitored laptop. Do not copy `agent-settings.json` to another laptop or Windows account.

The agent monitors the signed-in Windows account's Desktop, Documents, and Downloads folders, including redirected locations such as OneDrive. It also watches process starts and USB connection changes. Override the three default folders with `INSIDEX_MONITORED_FOLDER_1`, `_2`, or `_3`; add selected extra folders using `INSIDEX_EXTRA_MONITORED_FOLDERS` separated by semicolons in Windows. The manual `python agent.py` and `start-agent.ps1` flows remain available for troubleshooting.

The background agent logs are stored under `%LOCALAPPDATA%\InsideX`. To remove automatic startup for the current Windows account, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall-agent.ps1` from the copied `monitoring-agent` folder.

Install and run the agent separately on each employee laptop, while signed into the Windows account whose folders should be monitored. Each agent detects that laptop's computer name and that Windows account's known folders; it does not use the developer laptop's paths or monitor every account on the computer. The employee's InsideX sign-in determines which employee owns the submitted activity.

The Devices page should show the second computer as online within a few seconds. Create, rename, or delete a small file in a monitored folder, start an application, or connect a USB drive to demonstrate events on the Activities page. Stop monitoring with Ctrl+C; the device becomes offline after two minutes without a check-in. If the token expires, run the script again and sign in again.

## Employee sign-in

An administrator creates each employee account from the **Users** page. Employees use the same `/login` page with those credentials and are redirected to `/employee`. The employee dashboard is read-only and shows only that signed-in employee's activity totals, device check-ins, risk summary, and paginated activity history. The backend derives the employee identity from the verified token; it does not accept a user ID from the dashboard request. Admin pages and their APIs remain restricted to admin accounts.

Activity indicators are transparent rules, such as a removable device connection, file deletion, selected command shell launches, or a login outside configured hours. They identify events for review; they do not prove misconduct. The risk score is a simple weighted score calculated over the recent seven-day window.

## Demo notes

- Open `/` to reach login. Choose **Admin** or **Employee** before entering credentials. The backend checks that the account role matches the selected type; admins go to `/admin` and employee accounts go to `/employee`. Admin console APIs require the signed-in admin token.
- Dashboard totals, activity charts, user risk, behavior comparisons, alerts, devices, incidents, and reports use MongoDB records. Risk scoring is transparent and rule based; the project does not currently have labeled training data for a real machine-learning model.
- The agent sends an authenticated HTTP request to the backend laptop's `/api/activities` endpoint for each event. The backend verifies the login token and records the account, device, event type, details, and time in MongoDB. It checks in at `/api/devices/heartbeat` every five seconds. The admin browser requests recent activities every five seconds and device status every ten seconds, so new events appear without a page reload.
- Event submissions are tied to the signed-in account; the agent cannot choose another account by editing its event payload.
- The agent sends a device check-in every five seconds. Repeated file watcher notifications for the same action and path inside five seconds are coalesced, as are repeated starts of the same process inside 20 seconds.
- The activities endpoint returns the newest 30 events by default; request up to 100 with `?limit=100`.
- This is a classroom demo setup. Agent and browser traffic use HTTP on the local network, so use a trusted network and do not expose the ports publicly.

## System workflow and progress

1. An admin signs in, provisions employee accounts, and reviews organization-wide devices, events, alerts, and reports.
2. An employee signs in with the provisioned account and can review only their own monitoring summary and event history.
3. The monitoring agent signs in as that employee, checks in its device, and submits events. The backend associates each event with the account in its signed token.
4. The backend stores events and device check-ins in MongoDB, removes short-window duplicate submissions, calculates rule-based risk, and serves role-scoped dashboard data.

The project currently has the classroom MVP workflow: role-based login, employee provisioning, network-capable Windows agent, account-scoped event ingestion, admin pages, and the personal employee dashboard. The next progress steps are to verify this workflow with separate admin and employee accounts, improve event collection and review controls, then harden deployment with HTTPS, device enrollment/revocation, retention settings, and a proper agent installer/service. Machine-learning detection would require labeled training data and evaluation before it should replace the current explainable rules.
