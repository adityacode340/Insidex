import { useEffect, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import Panel from "../components/Panel";
import RiskBadge from "../components/RiskBadge";
import SecurityCenterNav from "../components/SecurityCenterNav";
import { getRiskSummary } from "../services/api";

function RiskAnalysis() {
  const [users, setUsers] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const load = async () => {
      try { const result = await getRiskSummary(); if (active) { setUsers(result.users || []); setAnalysis(result.analysis); setError(""); } }
      catch (loadError) { if (active) setError(loadError.message); }
      finally { if (active) setLoading(false); }
    };
    load(); const timer = window.setInterval(load, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  const risks = users.map((user) => user.risk).filter((risk) => risk && risk.activityCount > 0);
  const elevated = users.map((user) => ({ ...user, ...user.risk })).filter((user) => user.activityCount > 0 && ["High", "Critical"].includes(user.riskLevel));
  const average = risks.length ? Math.round(risks.reduce((sum, risk) => sum + risk.riskScore, 0) / risks.length) : null;
  const reasonCounts = new Map();
  for (const risk of risks) for (const reason of risk.reasons) reasonCounts.set(reason.replace(/ \(\d+\)$/, ""), (reasonCounts.get(reason.replace(/ \(\d+\)$/, "")) || 0) + 1);
  const reasons = [...reasonCounts.entries()].sort((a, b) => b[1] - a[1]);

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Risk Analysis</h1><p>Risk scores are calculated from real monitoring events recorded in the last seven days.</p>
    <SecurityCenterNav />
    {error ? <p role="alert">Could not load risk data: {error}</p> : null}
    <div className="risk-summary">
      <div className="risk-summary-card"><span>Average Risk Score</span><strong>{loading ? "…" : average === null ? "—" : average}</strong>{average === null ? <small>No employee events to score in this period</small> : <RiskBadge level={average >= 70 ? "Critical" : average >= 40 ? "High" : average >= 20 ? "Medium" : "Low"} />}</div>
      <div className="risk-summary-card"><span>Users With Activity</span><strong>{risks.filter((risk) => risk.activityCount > 0).length}</strong><small>Recorded during the period</small></div>
      <div className="risk-summary-card"><span>Elevated Risk Users</span><strong>{elevated.length}</strong><small>High or critical scores</small></div>
      <div className="risk-summary-card"><span>Recorded Events</span><strong>{risks.reduce((sum, risk) => sum + risk.activityCount, 0)}</strong><small>Employee events in the last seven days</small></div>
    </div>
    <div className="clarity-note"><strong>How to read this:</strong> risk is a weighted, rule-based indicator calculated per employee over seven days. It helps prioritize review; it does not prove misconduct. Employees with no events in this period are excluded from these score summaries.</div>
    <Panel title="Risk Factors" subtitle="Observed indicators from monitored events">
      {reasons.length ? <div className="risk-factors">{reasons.map(([reason, count]) => <div className="risk-factor" key={reason}><div className="risk-factor-info"><strong>{reason}</strong><span>Observed for {count} employee{count === 1 ? "" : "s"}</span></div><span>{count}</span></div>)}</div> : <p>{risks.length ? "No rule indicators were recorded for employees with activity in this period." : "No employee activity was recorded in the last seven days, so there are no risk factors to summarize."}</p>}
    </Panel>
    <Panel title="Users Requiring Attention" subtitle="Scores and reasons derived from their recent activity">
      {elevated.length ? <div className="risk-user-list">{elevated.map((user) => <div className="risk-user-row" key={user._id}><div><strong>{user.name}</strong><span>Score: {user.riskScore}/100 · {user.riskReasons?.join(" · ") || "No reason details"}</span></div><RiskBadge level={user.riskLevel} /></div>)}</div> : <p>{risks.length ? "No employee with activity currently meets the High or Critical review threshold." : "This list will populate when employee activity is received and a score reaches High or Critical."}</p>}
    </Panel>
    <Panel title="Scoring method" subtitle="Transparent rule-based calculation">
      <div className="detection-explanation"><p>{analysis?.message || "Risk scoring method information is loading."}</p><p>Risk uses events from the last seven days, capped at 100 points: USB connections add 25, file deletions add 8, administrative command processes add 15, and logins outside 6 a.m.–10 p.m. add 10.</p><p>Scores below 20 are Low, 20–39 Medium, 40–69 High, and 70 or above Critical. A USB insertion also creates a Medium review alert, even when the total risk score is below High; it is a review signal, not proof of misconduct.</p></div>
    </Panel>
  </div></main></div>;
}

export default RiskAnalysis;
