import { useEffect, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import Panel from "../components/Panel";
import RiskBadge from "../components/RiskBadge";
import SecurityCenterNav from "../components/SecurityCenterNav";
import { getUserBehavior, getUsers } from "../services/api";

function UserBehavior() {
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState("");
  const [days, setDays] = useState(7);
  const [behavior, setBehavior] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    getUsers().then((result) => {
      const available = result.users || [];
      setUsers(available);
      if (available.length) setUserId((current) => current || available[0]._id);
    }).catch((loadError) => setError(loadError.message));
  }, []);
  useEffect(() => {
    if (!userId) { setBehavior([]); setLoading(false); return undefined; }
    let active = true;
    setLoading(true);
    getUserBehavior(userId, days).then((result) => { if (active) { setBehavior(result.behavior || []); setError(""); } })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, days]);
  const selected = users.find((user) => user._id === userId);

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>User Behavior</h1><p>Compare recorded event counts with the immediately preceding period of equal length.</p>
    <SecurityCenterNav />
    {error ? <p role="alert">Could not load behavior data: {error}</p> : null}
    <div className="behavior-toolbar"><div><label htmlFor="behavior-user">User</label><select id="behavior-user" className="filter-select" value={userId} onChange={(event) => setUserId(event.target.value)}><option value="">Select a user</option>{users.map((user) => <option key={user._id} value={user._id}>{user.name} · {user.email}</option>)}</select></div><div><label htmlFor="behavior-period">Period</label><select id="behavior-period" className="filter-select" value={days} onChange={(event) => setDays(Number(event.target.value))}><option value="1">Today vs prior day</option><option value="7">Last 7 days vs prior 7</option><option value="30">Last 30 days vs prior 30</option></select></div></div>
    {selected ? <div className="details-panel"><strong>{selected.name}</strong><span> · {selected.email}</span></div> : null}
    {loading ? <p>Comparing recorded events…</p> : null}
    {!loading && !error && behavior.length ? <Panel title="Behavior Comparison" subtitle="Counts come directly from stored monitoring events; a baseline appears after events exist in both periods."><div className="table-container"><table className="behavior-table"><thead><tr><th>Event type</th><th>Prior period</th><th>Current period</th><th>Change</th><th>Assessment</th></tr></thead><tbody>{behavior.map((item) => <tr key={item.key}><td>{item.label}</td><td>{item.baseline}</td><td>{item.current}</td><td>{item.deviation === null ? "—" : `${item.deviation > 0 ? "+" : ""}${item.deviation}%`}</td><td>{item.status === "No baseline" ? <span>No baseline yet</span> : <RiskBadge level={item.status} />}</td></tr>)}</tbody></table></div></Panel> : null}
    {!loading && !userId ? <p>Create or select an account to view its monitoring data.</p> : null}
    <Panel title="About this comparison" subtitle="Based only on activity that the agent currently collects"><p>InsideX compares login/session events, file events, application starts, and USB events. It does not currently collect keystrokes, network transfer volumes, CPU usage, or a learned personal baseline. A new account will show no baseline until it has events in both periods.</p></Panel>
  </div></main></div>;
}

export default UserBehavior;
