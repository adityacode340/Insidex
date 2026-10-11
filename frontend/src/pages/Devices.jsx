import { useEffect, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { getDevices } from "../services/api";

function Devices() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadDevices() {
      try {
        const result = await getDevices();
        if (active) {
          setDevices(result.devices || []);
          setError("");
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDevices();
    const refresh = window.setInterval(loadDevices, 10000);
    return () => {
      active = false;
      window.clearInterval(refresh);
    };
  }, []);

  return (
    <div>
      <Sidebar />
      <main>
        <Navbar />
        <div className="page-content">
          <h1>Devices</h1>
          <p>Computers check in while the InsideX monitoring agent is running.</p>
          <div className="devices-header">
            <h2>Monitored Devices <span className="device-count">{devices.length}</span></h2>
            <span className="devices-refresh">Updates every 10 seconds</span>
          </div>
          <div className="devices-panel">
            {loading ? <p className="devices-message">Loading connected computers…</p> : null}
            {!loading && error ? <p className="devices-message">Could not load computers: {error}</p> : null}
            {!loading && !error ? (
              <table className="devices-table">
                <thead><tr><th>Device ID</th><th>Device Name</th><th>User</th><th>Operating System</th><th>Last check-in</th><th>Status</th></tr></thead>
                <tbody>
                  {devices.length === 0 ? <tr><td colSpan="6" className="devices-empty">No computers have checked in yet. Start the agent on a laptop to connect it.</td></tr> : devices.map((device) => (
                    <tr key={device.deviceId}>
                      <td>{device.deviceId}</td><td>{device.name}</td><td>{device.username}</td>
                      <td>{device.operatingSystem}</td>
                      <td>{device.lastSeen ? new Date(device.lastSeen).toLocaleString() : "—"}</td>
                      <td><span className={device.status === "online" ? "device-online" : "device-offline"}>{device.status === "online" ? "Online" : "Offline"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}

export default Devices;
