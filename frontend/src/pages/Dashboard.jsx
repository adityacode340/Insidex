import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import StatCard from "../components/StatCard";
import Panel from "../components/Panel";
import RiskBadge from "../components/RiskBadge";
import { getDashboard } from "../services/api";

const emptySummary = { totalUsers: 0, activeDevices: 0, activityCount: 0, todayActivities: 0, activeAlerts: 0, openIncidents: 0,
  averageRisk: 0, riskDistribution: { Low: 0, Medium: 0, High: 0, Critical: 0 }, activityTrend: [], highRiskUsers: [], recentActivities: [], recentAlerts: [] };

function Dashboard() {
  const [summary, setSummary] = useState(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      const result = await getDashboard();
      setSummary(result.summary || emptySummary);
      setError("");
    } catch (loadError) { setError(loadError.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const maxActivity = Math.max(1, ...summary.activityTrend.map((day) => day.count));
  const formatAction = (action = "Activity") => action.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Security Dashboard</h1>
    <p>Live overview from monitored users, devices, activities, alerts, and incidents.</p>
    {error ? <p role="alert">Could not refresh dashboard: {error}</p> : null}
    <div className="dashboard-stats">
      <StatCard label="Monitored Users" value={loading ? "…" : summary.totalUsers} description="Registered accounts" />
      <StatCard label="Active Devices" value={loading ? "…" : summary.activeDevices} description="Checked in within 2 minutes" />
      <StatCard label="Activities Today" value={loading ? "…" : summary.todayActivities} description={`${summary.activityCount} recorded in total`} />
      <StatCard label="Active Alerts" value={loading ? "…" : summary.activeAlerts} description="Awaiting review" />
      <StatCard label="Open Incidents" value={loading ? "…" : summary.openIncidents} description="Not yet resolved" />
    </div>

    <Panel title="Activity Trend" subtitle="Events recorded each day over the last seven days">
      {summary.activityTrend.length ? <div className="activity-chart"><div className="chart-y-label">Events</div><div className="chart-area"><div className="chart-grid-line" /><div className="chart-grid-line" /><div className="chart-grid-line" /><div className="chart-grid-line" /><div className="chart-bars">
        {summary.activityTrend.map((day) => <div className="chart-column" key={day.date}><div className="chart-bar" style={{ height: `${Math.max(day.count ? 8 : 0, (day.count / maxActivity) * 100)}%` }}>{day.count}</div><span>{day.label}</span></div>)}
      </div></div></div> : <p>No activity has been recorded in this period.</p>}
    </Panel>

    <div className="dashboard-two-column">
      <Panel title="Risk Distribution" subtitle="Current scores calculated from monitored events">
        <div className="risk-distribution">{Object.entries(summary.riskDistribution).map(([level, count]) => <div className="risk-distribution-row" key={level}><span><span className={`risk-dot ${level.toLowerCase()}-dot`} />{level}</span><strong>{count}</strong></div>)}</div>
        <p>Average score: {summary.averageRisk}/100</p>
      </Panel>
      <Panel title="Users Requiring Attention" subtitle="Highest current risk scores">
        {summary.highRiskUsers.length ? <div className="high-risk-user-list">{summary.highRiskUsers.map((user) => <div className="high-risk-user" key={user._id}><div><strong>{user.name}</strong><span>Risk score: {user.riskScore}</span></div><RiskBadge level={user.riskLevel} /></div>)}</div> : <p>No users currently have an elevated risk score.</p>}
      </Panel>
    </div>

    <Panel title="Recent Activity" subtitle="Latest events received from monitoring agents" actions={<Link to="/activities">View all</Link>}>
      {summary.recentActivities.length ? <div className="table-container"><table className="activities-table"><thead><tr><th>Time</th><th>User</th><th>Device</th><th>Activity</th><th>Resource</th></tr></thead><tbody>
        {summary.recentActivities.map((item) => <tr key={item._id}><td>{new Date(item.timestamp).toLocaleString()}</td><td>{item.username}</td><td>{item.deviceId}</td><td>{formatAction(item.action)}</td><td>{item.details?.file_name || item.details?.process_name || item.details?.file_path || "—"}</td></tr>)}
      </tbody></table></div> : <p>No activity received yet. Start an agent to populate this dashboard.</p>}
    </Panel>

    <Panel title="Recent Alerts" subtitle="Risk alerts generated from recorded activity" actions={<Link to="/alerts">View alerts</Link>}>
      {summary.recentAlerts.length ? <div className="high-risk-user-list">{summary.recentAlerts.map((alert) => <div className="high-risk-user" key={alert._id}><div><strong>{alert.userId?.name || alert.userId?.email || "Unknown user"}</strong><span>{alert.reasons?.join(" · ") || "Risk threshold reached"}</span></div><RiskBadge level={alert.riskLevel} /></div>)}</div> : <p>No alerts have been generated from the current activity.</p>}
    </Panel>
  </div></main></div>;
}

export default Dashboard;
