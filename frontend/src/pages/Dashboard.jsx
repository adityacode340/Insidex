import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import StatCard from "../components/StatCard";
import Panel from "../components/Panel";
import RiskBadge from "../components/RiskBadge";
import MonitoringStatus from "../components/MonitoringStatus";
import { getDashboard } from "../services/api";

const emptySummary = { totalUsers: 0, totalDevices: 0, activeDevices: 0, activityCount: 0, todayActivities: 0, activeAlerts: 0, openIncidents: 0,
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
  const hasTrendData = summary.activityTrend.some((day) => day.count > 0);
  const hasRiskData = Object.values(summary.riskDistribution).some((count) => count > 0);
  const formatAction = (action = "Activity") => action.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Security Dashboard</h1>
    <p>Organization overview. The cards and charts below use employee accounts and events received by the monitoring agent.</p>
    {error ? <p role="alert">Could not refresh dashboard: {error}</p> : null}
    <MonitoringStatus online={summary.activeDevices} total={summary.totalDevices} />
    <div className="dashboard-stats">
      <StatCard label="Employees" value={loading ? "…" : summary.totalUsers} description="Employee accounts created" />
      <StatCard label="Devices online" value={loading ? "…" : `${summary.activeDevices} / ${summary.totalDevices}`} description="Checked in during the last 2 minutes" />
      <StatCard label="Activities today" value={loading ? "…" : summary.todayActivities} description={`${summary.activityCount} events recorded in total`} />
      <StatCard label="Active alerts" value={loading ? "…" : summary.activeAlerts} description="Rule-triggered alerts awaiting review" />
      <StatCard label="Open incidents" value={loading ? "…" : summary.openIncidents} description="Investigation records not resolved" />
    </div>

    <Panel title="Activity Trend" subtitle="Number of events the backend received each day during the last seven days">
      {hasTrendData ? <div className="activity-chart"><div className="chart-y-label">Events</div><div className="chart-area"><div className="chart-grid-line" /><div className="chart-grid-line" /><div className="chart-grid-line" /><div className="chart-grid-line" /><div className="chart-bars">
        {summary.activityTrend.map((day) => <div className="chart-column" key={day.date}><div className="chart-bar" style={{ height: `${Math.max(day.count ? 8 : 0, (day.count / maxActivity) * 100)}%` }}>{day.count}</div><span>{day.label}</span></div>)}
      </div></div></div> : <div className="clarity-empty"><strong>No events received in the last seven days</strong><p>Connect an employee’s monitoring agent, then create or edit a file in a monitored folder or start an application. The chart will use those real events.</p><Link to="/devices">Check device connections</Link></div>}
    </Panel>

    <div className="dashboard-two-column">
      <Panel title="Risk Distribution" subtitle="Rule-based employee scores, calculated from events in the last seven days">
        {hasRiskData ? <><div className="risk-distribution">{Object.entries(summary.riskDistribution).map(([level, count]) => <div className="risk-distribution-row" key={level}><span><span className={`risk-dot ${level.toLowerCase()}-dot`} />{level}</span><strong>{count}</strong></div>)}</div><p>Average score: {summary.averageRisk}/100 across employees with recorded events.</p></> : <div className="clarity-empty"><strong>No employee risk scores to summarize yet</strong><p>Employees need recorded events before the seven-day rules can calculate a meaningful score. No activity is not the same as a confirmed low-risk result.</p></div>}
      </Panel>
      <Panel title="Employees Requiring Review" subtitle="Highest rule-based scores from accounts with recent activity">
        {summary.highRiskUsers.length ? <div className="high-risk-user-list">{summary.highRiskUsers.map((user) => <div className="high-risk-user" key={user._id}><div><strong>{user.name}</strong><span>Risk score: {user.riskScore}/100 · {user.riskReasons?.join(" · ") || "No reason details"}</span></div><RiskBadge level={user.riskLevel} /></div>)}</div> : <p>{hasRiskData ? "No employees currently meet the high-risk review threshold." : "This list will show employees with recorded activity whose rule-based score reaches High or Critical."}</p>}
      </Panel>
    </div>

    <Panel title="Recent Activity" subtitle="Latest events received from monitoring agents" actions={<Link to="/activities">View all</Link>}>
      {summary.recentActivities.length ? <div className="table-container"><table className="activities-table"><thead><tr><th>Time</th><th>Employee</th><th>Device</th><th>Activity</th><th>Resource</th></tr></thead><tbody>
        {summary.recentActivities.map((item) => <tr key={item._id}><td>{new Date(item.timestamp).toLocaleString()}</td><td>{item.username}</td><td>{item.deviceId}</td><td>{formatAction(item.action)}</td><td>{item.details?.file_name || item.details?.process_name || item.details?.file_path || "—"}</td></tr>)}
      </tbody></table></div> : <div className="clarity-empty"><strong>No events have arrived yet</strong><p>Start the monitoring agent with an employee account. Its events will appear here automatically.</p><Link to="/devices">Open device status</Link></div>}
    </Panel>

    <Panel title="Recent Alerts" subtitle="Risk alerts generated from recorded activity" actions={<Link to="/alerts">View alerts</Link>}>
      {summary.recentAlerts.length ? <div className="high-risk-user-list">{summary.recentAlerts.map((alert) => <div className="high-risk-user" key={alert._id}><div><strong>{alert.userId?.name || alert.userId?.email || "Unknown employee"}</strong><span>{alert.reasons?.join(" · ") || "Risk threshold reached"}</span></div><RiskBadge level={alert.riskLevel} /></div>)}</div> : <p>Alerts are created when the rule-based score reaches High or Critical. No alert currently needs review.</p>}
    </Panel>
  </div></main></div>;
}

export default Dashboard;
