# InsideX Desktop

InsideX Desktop is the Windows console for administrators and employees. The shared Node backend and MongoDB remain separate services; the desktop installer contains no server credentials or monitoring agent.

## Install the release

Run `release/InsideX Setup 1.0.0.exe` and follow the installer. The app creates Start menu and desktop shortcuts. On first launch, enter the backend URL on the sign-in screen, for example `http://localhost:5000/api` if the backend runs on this computer or `http://192.168.1.20:5000/api` if it runs on another computer. The backend must be running and reachable before sign-in.

For a classroom demonstration, run the backend on the admin laptop and keep it connected to MongoDB. Install the Windows monitoring agent separately on each employee laptop, configured with that backend URL and its employee account. Keep all computers on the same trusted network; do not expose the demo backend to the public internet.

## Build or run from source

Use Node.js and npm. From this `frontend` folder:

```powershell
npm install
npm run desktop:dev
```

Create a Windows installer:

```powershell
npm run desktop:dist
```

The installer and unpacked Windows application are written to `release/`. Packaging requires internet access the first time because Electron and the Windows installer tools are downloaded. The installer is unsigned because the project does not have a code-signing certificate; Windows may show its standard publisher warning.

## Release contents and limits

- The desktop app provides the role-based admin and employee console.
- The backend owns authentication, data storage, and APIs. Start it separately using the root project instructions.
- The monitoring agent runs separately on monitored Windows laptops and submits authenticated events to the backend.
- Configure the backend address on the sign-in page or later in the app's backend connection settings.
- This is a local-network classroom release. Use a trusted network and configure HTTPS before any wider deployment.
