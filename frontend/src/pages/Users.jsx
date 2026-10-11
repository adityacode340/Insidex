import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { createUser, getUsers } from "../services/api";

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

  const filtered = users.filter((user) => {
    const matchesText = `${user.name} ${user.email}`.toLowerCase().includes(search.toLowerCase());
    return matchesText && (riskFilter === "All Risk Levels" || user.riskLevel === riskFilter);
  });

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Users</h1><p>Accounts and activity risk calculated from recorded monitoring events.</p>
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
      <div className="users-panel-header"><div><h2>Accounts</h2><p>{filtered.length} of {users.length} accounts</p></div></div>
      {loading ? <p className="devices-message">Loading accounts…</p> : !error ? <div className="table-container"><table className="activities-table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Risk</th><th>Activities</th><th>Devices</th><th>Last seen</th><th>Details</th></tr></thead>
        <tbody>{filtered.length ? filtered.map((user) => {
          const online = user.devices?.some((device) => Date.now() - new Date(device.lastSeen).getTime() < 120000);
          return <tr key={user._id}>
            <td><strong>{user.name}</strong></td><td>{user.email}</td><td>{user.role}</td>
            <td><span className={`risk-${(user.riskLevel || "Low").toLowerCase()}`}>{user.riskLevel || "Low"} ({user.riskScore || 0})</span></td>
            <td>{user.activityCount || 0}</td><td>{user.devices?.length || 0}</td>
            <td>{user.lastSeen ? new Date(user.lastSeen).toLocaleString() : "Never"}</td>
            <td><Link to={`/user-details?id=${user._id}`}>View</Link> · <span className={online ? "device-online" : "device-offline"}>{online ? "Online" : "Offline"}</span></td>
          </tr>;
        }) : <tr><td colSpan="8" className="devices-empty">No matching accounts.</td></tr>}</tbody>
      </table></div> : null}
    </div>
  </div></main></div>;
}

export default Users;
