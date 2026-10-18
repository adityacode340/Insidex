import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { createUser, deleteUser, getUsers } from "../services/api";
import EmployeeAccessAction from "../components/EmployeeAccessAction";

function Users() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("All Risk Levels");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const loadUsers = useCallback(async () => {
    try { const result = await getUsers(); setUsers(result.users || []); setError(""); }
    catch (loadError) { setError(loadError.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadUsers(); }, [loadUsers]);

  async function handleCreate(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSaving(true); setFormError(""); setNotice("");
    try {
      const created = await createUser({ name: form.get("name"), email: form.get("email"), password: form.get("password") });
      formElement.reset();
      setShowForm(false);
      setNotice(`Employee account created for ${created.user.email}. Use the password you entered when signing in from that employee's monitoring agent.`);
      await loadUsers();
    } catch (createError) { setFormError(createError.message); }
    finally { setSaving(false); }
  }

  async function handleDelete(user) {
    if (!window.confirm(`Delete employee account for ${user.name}? This is allowed only when the account has no devices or monitoring/investigation history.`)) return;
    setDeletingId(user._id); setError(""); setNotice("");
    try {
      await deleteUser(user._id);
      setNotice(`Employee account for ${user.email} was deleted.`);
      await loadUsers();
    } catch (deleteError) { setError(deleteError.message); }
    finally { setDeletingId(""); }
  }

  const employees = users.filter((user) => user.role === "employee");
  const filtered = employees.filter((user) => {
    const matchesText = `${user.name} ${user.email}`.toLowerCase().includes(search.toLowerCase());
    return matchesText && (riskFilter === "All Risk Levels" || user.riskLevel === riskFilter);
  });

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Employees</h1><p>Employee accounts, monitored devices, and activity risk calculated from recorded events.</p>
    <div className="users-toolbar">
      <input className="search-input" placeholder="Search name or email…" value={search} onChange={(event) => setSearch(event.target.value)} />
      <select className="filter-select" value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)}>
        { ["All Risk Levels", "Low", "Medium", "High", "Critical"].map((risk) => <option key={risk}>{risk}</option>) }
      </select>
      <button className="primary-button" onClick={() => setShowForm((shown) => !shown)}>{showForm ? "Close" : "Add Employee"}</button>
    </div>
    {showForm ? <form className="users-panel user-create-form" onSubmit={handleCreate}>
      <h2>Create monitored employee account</h2>
      <p>Use this employee account to sign in from the monitoring agent laptop.</p>
      <div className="users-toolbar">
        <input className="search-input" name="name" placeholder="Full name" required />
        <input className="search-input" name="email" type="email" placeholder="Email" required />
        <input className="search-input" name="password" type="password" minLength="8" placeholder="Temporary password (8+ characters)" required />
        <button className="primary-button" disabled={saving}>{saving ? "Creating…" : "Create account"}</button>
      </div>
      {formError ? <p role="alert">{formError}</p> : null}
    </form> : null}
    {error ? <p role="alert">Failed to load users: {error}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
    <div className="users-panel">
      <div className="users-panel-header"><div><h2>Employee accounts</h2><p>{filtered.length} of {employees.length} employees. Accounts with monitoring history are retained so old records stay attributable.</p></div></div>
      {loading ? <p className="devices-message">Loading accounts…</p> : !error ? <div className="table-container"><table className="activities-table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th><th>Risk</th><th>Activities</th><th>Devices</th><th>Last seen</th><th>Details</th><th>Actions</th></tr></thead>
        <tbody>{filtered.length ? filtered.map((user) => {
          const online = user.devices?.some((device) => Date.now() - new Date(device.lastSeen).getTime() < 120000);
          return <tr key={user._id}>
            <td><strong>{user.name}</strong></td><td>{user.email}</td><td>{user.role}</td>
            <td><span className={user.status === "suspended" ? "status-reviewed" : "status-active"}>{user.status === "suspended" ? "Suspended" : "Active"}</span>{user.status === "suspended" && user.suspensionReason ? <small title={user.suspensionReason}> · Reason</small> : null}</td>
            <td><span className={`risk-${(user.riskLevel || "Low").toLowerCase()}`}>{user.riskLevel || "Low"} ({user.riskScore || 0})</span></td>
            <td>{user.activityCount || 0}</td><td>{user.devices?.length || 0}</td>
            <td>{user.lastSeen ? new Date(user.lastSeen).toLocaleString() : "Never"}</td>
            <td><Link to={`/user-details?id=${user._id}`}>View</Link> · <span className={online ? "device-online" : "device-offline"}>{online ? "Online" : "Offline"}</span></td>
            <td><EmployeeAccessAction employee={user} onUpdated={(updatedUser) => setUsers((current) => current.map((item) => item._id === updatedUser._id ? { ...item, ...updatedUser } : item))} /><button type="button" className="danger-button" disabled={deletingId === user._id} onClick={() => handleDelete(user)}>{deletingId === user._id ? "Deleting…" : "Delete"}</button></td>
          </tr>;
        }) : <tr><td colSpan="10" className="devices-empty">No matching employees.</td></tr>}</tbody>
      </table></div> : null}
    </div>
  </div></main></div>;
}

export default Users;
