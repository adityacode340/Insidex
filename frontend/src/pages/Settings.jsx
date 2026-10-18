import { useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { applyTheme, getThemePreference } from "../utils/theme";
import { checkBackend, getApiBaseUrl, saveApiBaseUrl } from "../services/api";

function Settings() {
  const [theme, setTheme] = useState(getThemePreference);
  const [backendUrl, setBackendUrl] = useState(getApiBaseUrl);
  const [serverMessage, setServerMessage] = useState("");
  const [checkingServer, setCheckingServer] = useState(false);
  const selectTheme = (nextTheme) => setTheme(applyTheme(nextTheme));

  async function saveBackend(event) {
    event.preventDefault();
    try {
      saveApiBaseUrl(backendUrl);
      setBackendUrl(getApiBaseUrl());
      setCheckingServer(true);
      setServerMessage("Checking backend…");
      const result = await checkBackend();
      setServerMessage(result.message || "Backend connection successful.");
    } catch (error) {
      setServerMessage(error.message);
    } finally {
      setCheckingServer(false);
    }
  }

  return <div><Sidebar /><main><Navbar /><div className="page-content account-page">
    <div className="account-page-heading"><div><h1>Settings</h1><p>Choose how InsideX looks on this browser.</p></div></div>
    <section className="reusable-panel settings-panel" aria-labelledby="appearance-title">
      <div className="reusable-panel-header"><div><h2 id="appearance-title">Appearance</h2><p>Your choice is saved on this device and applies across InsideX pages.</p></div></div>
      <fieldset className="theme-options"><legend>Color theme</legend>
        <label className={`theme-option ${theme === "dark" ? "selected" : ""}`}><input type="radio" name="theme" value="dark" checked={theme === "dark"} onChange={() => selectTheme("dark")} /><span className="theme-preview theme-preview-dark" aria-hidden="true"><i /><i /><i /></span><span><strong>Dark</strong><small>Low-light console appearance</small></span></label>
        <label className={`theme-option ${theme === "light" ? "selected" : ""}`}><input type="radio" name="theme" value="light" checked={theme === "light"} onChange={() => selectTheme("light")} /><span className="theme-preview theme-preview-light" aria-hidden="true"><i /><i /><i /></span><span><strong>Light</strong><small>Bright appearance for daytime use</small></span></label>
      </fieldset>
    </section>
    <section className="reusable-panel settings-panel" aria-labelledby="backend-title">
      <div className="reusable-panel-header"><div><h2 id="backend-title">Backend connection</h2><p>Connect this desktop app to the computer hosting the InsideX backend.</p></div></div>
      <form onSubmit={saveBackend}>
        <div className="form-group"><label htmlFor="settings-backend-url">Backend server URL</label><input id="settings-backend-url" type="url" value={backendUrl} onChange={(event) => setBackendUrl(event.target.value)} placeholder="http://localhost:5000/api" required /><small>Use the backend laptop’s local network address when connecting from another computer.</small></div>
        <button className="primary-button" type="submit" disabled={checkingServer}>{checkingServer ? "Checking…" : "Save and test connection"}</button>
        {serverMessage ? <p role="status">{serverMessage}</p> : null}
      </form>
    </section>
  </div></main></div>;
}

export default Settings;
