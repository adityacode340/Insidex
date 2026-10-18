import { useCallback, useEffect, useMemo, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import Panel from "../components/Panel";
import RiskBadge from "../components/RiskBadge";
import { addIncidentNote, createIncident, deleteIncident, getIncidents, getUsers, updateIncidentStatus } from "../services/api";
import SecurityCenterNav from "../components/SecurityCenterNav";
import EmployeeAccessAction from "../components/EmployeeAccessAction";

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
  const [deletingId, setDeletingId] = useState("");
  const [noteDrafts, setNoteDrafts] = useState({});
  const [noteSavingId, setNoteSavingId] = useState("");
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
  async function saveNote(incident) {
    const message = (noteDrafts[incident._id] || "").trim();
    if (!message) return;
    setNoteSavingId(incident._id); setError("");
    try {
      const result = await addIncidentNote(incident._id, message);
      setIncidents((current) => current.map((item) => item._id === incident._id ? result.incident : item));
      setNoteDrafts((current) => ({ ...current, [incident._id]: "" }));
    } catch (noteError) { setError(noteError.message); }
    finally { setNoteSavingId(""); }
  }
  async function removeIncident(incident) {
    if (!window.confirm(`Permanently delete the investigation “${incident.title}”? Use Resolved instead if you need to keep it in the audit history.`)) return;
    setDeletingId(incident._id);
    try {
      await deleteIncident(incident._id);
      setIncidents((current) => current.filter((item) => item._id !== incident._id));
      setError("");
    } catch (deleteError) { setError(deleteError.message); }
    finally { setDeletingId(""); }
  }
  const countStatus = (value) => incidents.filter((incident) => incident.status === value).length;

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Incidents</h1><p>Investigation records created by an administrator and stored in the database.</p>
    <SecurityCenterNav />
    <div className="incident-filters"><input className="search-input" placeholder="Search incidents…" value={search} onChange={(event) => setSearch(event.target.value)} /><select className="filter-select" value={severity} onChange={(event) => setSeverity(event.target.value)}>{["All Severities", "Low", "Medium", "High", "Critical"].map((value) => <option key={value}>{value}</option>)}</select><select className="filter-select" value={status} onChange={(event) => setStatus(event.target.value)}>{["All Statuses", "Open", "Investigating", "Resolved"].map((value) => <option key={value}>{value}</option>)}</select><button className="primary-button" onClick={() => setShowForm((value) => !value)}>{showForm ? "Close" : "Create Incident"}</button></div>
    {showForm ? <form className="users-panel user-create-form" onSubmit={submitIncident}><h2>New incident</h2><div className="users-toolbar"><input className="search-input" name="title" placeholder="Incident title" required /><select className="filter-select" name="userId" required defaultValue=""><option value="" disabled>Select account</option>{users.map((user) => <option key={user._id} value={user._id}>{user.name} · {user.email}</option>)}</select><select className="filter-select" name="severity" defaultValue="Medium">{["Low", "Medium", "High", "Critical"].map((value) => <option key={value}>{value}</option>)}</select><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save incident"}</button></div><textarea className="search-input" name="description" placeholder="Investigation notes" rows="3" /></form> : null}
    {error ? <p role="alert">{error}</p> : null}
    <div className="incident-summary">{[["Open", countStatus("open")], ["Investigating", countStatus("investigating")], ["Resolved", countStatus("resolved")], ["Critical", incidents.filter((item) => item.severity === "Critical" && item.status !== "resolved").length]].map(([label, value]) => <div className="incident-summary-card" key={label}><span>{label}</span><strong>{loading ? "…" : value}</strong></div>)}</div>
    <Panel title="Security Incidents" subtitle={`${filtered.length} stored incident${filtered.length === 1 ? "" : "s"}. Each linked alert and admin response is kept in the incident timeline.`}>
      {loading ? <p>Loading incidents…</p> : <div className="table-container"><table className="incidents-table"><thead><tr><th>Title</th><th>Account</th><th>Severity</th><th>Status</th><th>Created</th><th>Update</th><th>Employee access</th><th>Response history</th><th>Actions</th></tr></thead><tbody>{filtered.length ? filtered.map((incident) => <tr key={incident._id}><td><strong>{incident.title}</strong><br />{incident.description}{incident.alertId ? <small className="incident-linked-alert">Linked alert</small> : null}</td><td>{incident.userId?.name || incident.userId?.email || "Unknown"}</td><td><RiskBadge level={incident.severity} /></td><td>{incident.status}</td><td>{new Date(incident.createdAt).toLocaleString()}</td><td><select className="filter-select" value={incident.status} onChange={(event) => setIncidentStatus(incident._id, event.target.value)}><option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option></select></td><td><EmployeeAccessAction employee={incident.userId} context={{ incidentId: incident._id }} onUpdated={(user) => { setIncidents((current) => current.map((item) => item._id === incident._id ? { ...item, userId: user } : item)); refresh(); }} /></td><td><details className="incident-timeline"><summary>{incident.timeline?.length || 0} updates</summary><ol>{(incident.timeline || []).slice().reverse().map((entry) => <li key={entry._id}><strong>{entry.type === "note" ? "Response note" : entry.type === "access" ? "Account action" : entry.type === "status" ? "Status update" : "Incident opened"}</strong><p>{entry.message}</p><small>{entry.actorId?.name || "Administrator"} · {new Date(entry.createdAt).toLocaleString()}</small></li>)}</ol><label className="incident-note-label" htmlFor={`note-${incident._id}`}>Add response note</label><textarea id={`note-${incident._id}`} className="search-input" rows="2" maxLength="2000" placeholder="Record what was reviewed or decided" value={noteDrafts[incident._id] || ""} onChange={(event) => setNoteDrafts((current) => ({ ...current, [incident._id]: event.target.value }))} /><button type="button" className="secondary-button" disabled={!noteDrafts[incident._id]?.trim() || noteSavingId === incident._id} onClick={() => saveNote(incident)}>{noteSavingId === incident._id ? "Saving…" : "Add note"}</button></details></td><td><button type="button" className="danger-button" disabled={deletingId === incident._id} onClick={() => removeIncident(incident)}>{deletingId === incident._id ? "Deleting…" : "Delete"}</button></td></tr>) : <tr><td colSpan="9" className="devices-empty">{incidents.length ? "No incidents match your filters." : "No investigation records yet. Open an incident from an alert when it needs follow-up."}</td></tr>}</tbody></table></div>}
    </Panel>
  </div></main></div>;
}

export default Incidents;
