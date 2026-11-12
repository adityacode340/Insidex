import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import RiskBadge from "../components/RiskBadge";
import { getUser } from "../services/api";

const labelAction = (action = "Activity") => action.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const formatDate = (date) => date && !Number.isNaN(new Date(date).getTime()) ? new Date(date).toLocaleString() : "—";

function UserDetails() {
  const [params] = useSearchParams();
  const userId = params.get("id");
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!userId) return () => { active = false; };
    getUser(userId).then((result) => { if (active) { setUser(result.user); setError(""); } })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);
  const risk = user?.risk || { riskScore: 0, riskLevel: "Low", reasons: [] };
  const lastLogin = user?.activities?.find((activity) => activity.activityType === "login");

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <div className="details-header"><div><h1>Account Details</h1><p>Profile and monitoring data stored by InsideX</p></div><Link className="secondary-button" to="/users">Back to Users</Link></div>
    {loading && userId ? <p>Loading account data…</p> : null}
    {error || !userId ? <p role="alert">{error || "Choose an account from the Users page."}</p> : null}
    {user ? <>
      <div className="user-profile"><div className="profile-avatar">{user.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div><div className="profile-info"><h2>{user.name}</h2><p>{user.email}</p><div className="profile-tags"><span>{user.role}</span><span>Created {formatDate(user.createdAt)}</span></div></div><div className="profile-risk"><span>7 day risk score</span><strong>{risk.riskScore}</strong><RiskBadge level={risk.riskLevel} /></div></div>
      <div className="details-grid">
        <div className="details-panel"><h2>Account</h2><div className="details-row"><span>User ID</span><strong>{user._id}</strong></div><div className="details-row"><span>Name</span><strong>{user.name}</strong></div><div className="details-row"><span>Email</span><strong>{user.email}</strong></div><div className="details-row"><span>Role</span><strong>{user.role}</strong></div><div className="details-row"><span>Access</span><strong>{user.status === "suspended" ? "Suspended" : "Active"}</strong></div>{user.status === "suspended" ? <div className="details-row"><span>Suspension reason</span><strong>{user.suspensionReason || "—"}</strong></div> : null}{risk.riskResetAt ? <div className="details-row"><span>Risk baseline reset</span><strong>{formatDate(risk.riskResetAt)}</strong></div> : null}<div className="details-row"><span>Created</span><strong>{formatDate(user.createdAt)}</strong></div><div className="details-row"><span>Last login event</span><strong>{formatDate(lastLogin?.timestamp)}</strong></div></div>
        <div className="details-panel"><h2>Monitored Devices</h2>{user.devices?.length ? user.devices.map((device) => <div className="details-row" key={device._id}><span>{device.name}<small>{device.operatingSystem} · {device.ipAddress || "IP unavailable"}</small></span><strong>{formatDate(device.lastSeen)}</strong></div>) : <p>No device has checked in for this account.</p>}</div>
      </div>
      <div className="details-panel"><h2>Security Summary</h2><div className="security-summary"><div className="security-stat"><span>Total Activities</span><strong>{user.activityCount}</strong></div><div className="security-stat"><span>Recent Alerts</span><strong>{user.alerts?.length || 0}</strong></div><div className="security-stat"><span>Incidents</span><strong>{user.incidents?.length || 0}</strong></div><div className="security-stat"><span>Risk Level</span><strong>{risk.riskLevel}</strong></div></div><p>{risk.reasons.length ? risk.reasons.join(" · ") : "No risk indicators in the last seven days."}</p></div>
      <div className="details-panel"><h2>Admin action history</h2>{user.adminActions?.length ? <div className="table-container"><table className="user-activity-table"><thead><tr><th>Time</th><th>Action</th><th>Administrator</th><th>Reason / note</th><th>Related record</th></tr></thead><tbody>{user.adminActions.map((entry) => <tr key={entry._id}><td>{formatDate(entry.createdAt)}</td><td>{labelAction(entry.action)}</td><td>{entry.actorId?.name || entry.actorId?.email || "Administrator"}</td><td>{entry.reason || "—"}</td><td>{entry.alertId ? "Alert" : entry.incidentId ? "Incident" : "—"}</td></tr>)}</tbody></table></div> : <p>No administrator actions have been recorded.</p>}</div>
      <div className="details-panel"><h2>Recent Activity</h2><div className="table-container"><table className="user-activity-table"><thead><tr><th>Time</th><th>Device</th><th>Activity</th><th>Resource</th></tr></thead><tbody>{user.activities?.length ? user.activities.map((activity) => <tr key={activity._id}><td>{formatDate(activity.timestamp)}</td><td>{activity.deviceId}</td><td>{labelAction(activity.action)}</td><td>{activity.details?.file_name || activity.details?.file_path || activity.details?.process_name || activity.details?.message || "—"}</td></tr>) : <tr><td colSpan="4">No recorded activity for this account.</td></tr>}</tbody></table></div></div>
    </> : null}
  </div></main></div>;
}

export default UserDetails;
