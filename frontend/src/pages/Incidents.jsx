import { useCallback, useEffect, useMemo, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import Panel from "../components/Panel";
import RiskBadge from "../components/RiskBadge";
import { createIncident, getIncidents, getUsers, updateIncidentStatus } from "../services/api";

function Incidents() {
  const [incidents, setIncidents] = useState([]);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("All Severities");
  const [status, setStatus] = useState("All Statuses");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const refresh = useCallback(async () => {
    try { const result = await getIncidents(); setIncidents(result.incidents || []); setError(""); }
    catch (loadError) { setError(loadError.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    refresh(); getUsers().then((result) => setUsers(result.users || [])).catch((loadError) => setError(loadError.message));
    const timer = window.setInterval(refresh, 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const filtered = useMemo(() => incidents.filter((incident) => {
    const userName = incident.userId?.name || incident.userId?.email || "";
    const matches = `${incident.title} ${incident.description} ${userName}`.toLowerCase().includes(search.toLowerCase());
    return matches && (severity === "All Severities" || incident.severity === severity) && (status === "All Statuses" || incident.status === status.toLowerCase());
  }), [incidents, search, severity, status]);

  async function submitIncident(event) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    setSaving(true); setError("");
    try {
      await createIncident({ title: form.get("title"), description: form.get("description"), userId: form.get("userId"), severity: form.get("severity") });
      element.reset(); setShowForm(false); await refresh();
    } catch (saveError) { setError(saveError.message); }
    finally { setSaving(false); }
  }
  async function setIncidentStatus(id, nextStatus) {
    try { const result = await updateIncidentStatus(id, nextStatus); setIncidents((current) => current.map((item) => item._id === id ? result.incident : item)); }
    catch (updateError) { setError(updateError.message); }
  }
  const countStatus = (value) => incidents.filter((incident) => incident.status === value).length;

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Incidents</h1><p>Investigation records created by an administrator and stored in the database.</p>
    <div className="incident-filters"><input className="search-input" placeholder="Search incidents…" value={search} onChange={(event) => setSearch(event.target.value)} /><select className="filter-select" value={severity} onChange={(event) => setSeverity(event.target.value)}>{["All Severities", "Low", "Medium", "High", "Critical"].map((value) => <option key={value}>{value}</option>)}</select><select className="filter-select" value={status} onChange={(event) => setStatus(event.target.value)}>{["All Statuses", "Open", "Investigating", "Resolved"].map((value) => <option key={value}>{value}</option>)}</select><button className="primary-button" onClick={() => setShowForm((value) => !value)}>{showForm ? "Close" : "Create Incident"}</button></div>
    {showForm ? <form className="users-panel user-create-form" onSubmit={submitIncident}><h2>New incident</h2><div className="users-toolbar"><input className="search-input" name="title" placeholder="Incident title" required /><select className="filter-select" name="userId" required defaultValue=""><option value="" disabled>Select account</option>{users.map((user) => <option key={user._id} value={user._id}>{user.name} · {user.email}</option>)}</select><select className="filter-select" name="severity" defaultValue="Medium">{["Low", "Medium", "High", "Critical"].map((value) => <option key={value}>{value}</option>)}</select><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save incident"}</button></div><textarea className="search-input" name="description" placeholder="Investigation notes" rows="3" /></form> : null}
    {error ? <p role="alert">{error}</p> : null}
    <div className="incident-summary">{[["Open", countStatus("open")], ["Investigating", countStatus("investigating")], ["Resolved", countStatus("resolved")], ["Critical", incidents.filter((item) => item.severity === "Critical" && item.status !== "resolved").length]].map(([label, value]) => <div className="incident-summary-card" key={label}><span>{label}</span><strong>{loading ? "…" : value}</strong></div>)}</div>
    <Panel title="Security Incidents" subtitle={`${filtered.length} stored incident${filtered.length === 1 ? "" : "s"}`}>
      {loading ? <p>Loading incidents…</p> : <div className="table-container"><table className="incidents-table"><thead><tr><th>Title</th><th>Account</th><th>Severity</th><th>Status</th><th>Created</th><th>Update</th></tr></thead><tbody>{filtered.length ? filtered.map((incident) => <tr key={incident._id}><td><strong>{incident.title}</strong><br />{incident.description}</td><td>{incident.userId?.name || incident.userId?.email || "Unknown"}</td><td><RiskBadge level={incident.severity} /></td><td>{incident.status}</td><td>{new Date(incident.createdAt).toLocaleString()}</td><td><select className="filter-select" value={incident.status} onChange={(event) => setIncidentStatus(incident._id, event.target.value)}><option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option></select></td></tr>) : <tr><td colSpan="6" className="devices-empty">No incidents match. Incidents are only shown after an administrator creates them.</td></tr>}</tbody></table></div>}
    </Panel>
  </div></main></div>;
}

export default Incidents;
