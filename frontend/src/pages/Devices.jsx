import { useEffect, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import MonitoringStatus from "../components/MonitoringStatus";
import { deleteDevice, getDevices } from "../services/api";

function Devices() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removingId, setRemovingId] = useState("");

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

  const onlineCount = devices.filter((device) => device.status === "online").length;

  async function removeDevice(device) {
    if (device.status === "online") return;
    if (!window.confirm(`Remove offline device “${device.name}” from the device list? Its activity history will be kept. If its agent starts again, it may register again.`)) return;
    setRemovingId(device.deviceId);
    setError("");
    try {
      await deleteDevice(device.deviceId);
      setDevices((current) => current.filter((item) => item.deviceId !== device.deviceId));
    } catch (removeError) { setError(removeError.message); }
    finally { setRemovingId(""); }
  }

  return (
    <div>
      <Sidebar />
      <main>
        <Navbar />
        <div className="page-content">
          <h1>Devices</h1>
          <p>Computers check in while the InsideX monitoring agent is running.</p>
          <MonitoringStatus online={onlineCount} total={devices.length} />
          <div className="devices-header">
            <h2>Monitored Devices <span className="device-count">{devices.length}</span></h2>
            <span className="devices-refresh">Updates every 10 seconds</span>
          </div>
          <div className="devices-panel">
            {loading ? <p className="devices-message">Loading connected computers…</p> : null}
            {!loading && error ? <p className="devices-message">Could not load computers: {error}</p> : null}
            {!loading && !error ? (
              <table className="devices-table">
                <thead><tr><th>Device ID</th><th>Device Name</th><th>Employee</th><th>Operating System</th><th>Last check-in</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {devices.length === 0 ? <tr><td colSpan="7" className="devices-empty">No computers have checked in yet. Create an employee account, then run the monitoring agent on that employee’s laptop and sign in with the employee credentials. The device will appear here after its first check-in.</td></tr> : devices.map((device) => (
                    <tr key={device.deviceId}>
                      <td>{device.deviceId}</td><td>{device.name}</td><td>{device.username}</td>
                      <td>{device.operatingSystem}</td>
                      <td>{device.lastSeen ? new Date(device.lastSeen).toLocaleString() : "—"}</td>
                      <td><span className={device.status === "online" ? "device-online" : "device-offline"}>{device.status === "online" ? "Online" : "Offline"}</span></td>
                      <td>{device.status === "offline" ? <button type="button" className="danger-button" disabled={removingId === device.deviceId} onClick={() => removeDevice(device)}>{removingId === device.deviceId ? "Removing…" : "Remove"}</button> : <span className="device-online" title="Stop the agent before removing a device">In use</span>}</td>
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
