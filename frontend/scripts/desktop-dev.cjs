const { spawn } = require("node:child_process");
const path = require("node:path");
let electronBinary;
try {
  electronBinary = require("electron");
} catch (error) {
  if (error.code === "MODULE_NOT_FOUND" || error.message.includes("Electron failed to install correctly")) {
    console.error("Electron is not fully installed. From the frontend folder, run `npm run desktop:install` once, then run `npm run desktop:dev`.");
    process.exit(1);
  }
  throw error;
}

const frontendDir = path.resolve(__dirname, "..");
// Vite exposes its CLI as a package executable but intentionally blocks
// require.resolve("vite/bin/vite.js") through its package exports map.
const viteCli = path.join(frontendDir, "node_modules", "vite", "bin", "vite.js");
if (!require("node:fs").existsSync(viteCli)) {
  console.error("Vite is not installed. From the frontend folder, run `npm run desktop:install` first.");
  process.exit(1);
}
const vite = spawn(process.execPath, [viteCli, "--host", "127.0.0.1", "--strictPort"], {
  cwd: frontendDir,
  stdio: "inherit",
});

let desktop;
let stopping = false;

async function waitForVite() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (vite.exitCode !== null) throw new Error("Vite stopped before it became ready.");
    try {
      const response = await fetch("http://127.0.0.1:5173");
      if (response.ok) return;
    } catch {
      // Vite is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Timed out waiting for the frontend development server.");
}

function stop() {
  if (stopping) return;
  stopping = true;
  if (desktop && desktop.exitCode === null) desktop.kill();
  if (vite.exitCode === null) vite.kill();
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

waitForVite()
  .then(() => {
    // Launch the frontend package root so Electron can resolve its package.json
    // "main" entry (electron/main.cjs).
    desktop = spawn(electronBinary, [frontendDir], {
      cwd: frontendDir,
      env: { ...process.env, INSIDEX_DEV_SERVER: "http://127.0.0.1:5173" },
      stdio: "inherit",
    });
    desktop.on("exit", (code) => {
      stop();
      process.exitCode = code || 0;
    });
  })
  .catch((error) => {
    console.error(error.message);
    stop();
    process.exitCode = 1;
  });
