import { useCallback, useEffect, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import Panel from "../components/Panel";
import { getReport } from "../services/api";

const dateInputValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const displayDate = (value) => value ? new Date(value).toLocaleString() : "—";

function Reports() {
  const [type, setType] = useState("activities");
  const [end, setEnd] = useState(dateInputValue(new Date()));
  const [start, setStart] = useState(() => { const date = new Date(); date.setDate(date.getDate() - 6); return dateInputValue(date); });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const generate = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await getReport({ type, start, end }); setReport(result.report); }
    catch (loadError) { setError(loadError.message); }
    finally { setLoading(false); }
  }, [type, start, end]);
  useEffect(() => { generate(); }, [generate]);

  const columns = {
    activities: ["Time", "User", "Device", "Activity", "Resource"],
    alerts: ["Time", "User", "Risk score", "Risk level", "Status"],
    incidents: ["Time", "Title", "User", "Severity", "Status"],
    devices: ["Device ID", "Name", "User", "Operating system", "Status", "Last check-in"],
  }[type];
  const getCells = (row) => {
    if (type === "activities") return [displayDate(row.timestamp), row.username, row.deviceId, row.action?.replaceAll("_", " "), row.details?.file_name || row.details?.file_path || row.details?.process_name || "—"];
    if (type === "alerts") return [displayDate(row.createdAt), row.userId?.name || row.userId?.email || "—", row.riskScore, row.riskLevel, row.status];
    if (type === "incidents") return [displayDate(row.createdAt), row.title, row.userId?.name || row.userId?.email || "—", row.severity, row.status];
    return [row.deviceId, row.name, row.username, row.operatingSystem, row.status, displayDate(row.lastSeen)];
  };
  function exportCsv() {
    if (!report?.rows?.length) return;
    const escape = (cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`;
    const content = [columns, ...report.rows.map(getCells)].map((row) => row.map(escape).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `insidex-${type}-${start}-to-${end}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  return <div><Sidebar /><main><Navbar /><div className="page-content">
    <h1>Reports</h1><p>Generate a current report from stored InsideX records.</p>
    <div className="report-filters"><div className="report-field"><label htmlFor="report-type">Report type</label><select id="report-type" className="filter-select" value={type} onChange={(event) => setType(event.target.value)}><option value="activities">Activity report</option><option value="alerts">Alert report</option><option value="incidents">Incident report</option><option value="devices">Device inventory</option></select></div><div className="report-field"><label htmlFor="report-start">Start date</label><input id="report-start" type="date" className="date-input" value={start} onChange={(event) => setStart(event.target.value)} /></div><div className="report-field"><label htmlFor="report-end">End date</label><input id="report-end" type="date" className="date-input" value={end} onChange={(event) => setEnd(event.target.value)} /></div><button className="primary-button" onClick={generate} disabled={loading}>{loading ? "Generating…" : "Generate Report"}</button></div>
    {error ? <p role="alert">Could not generate report: {error}</p> : null}
    {report ? <>
      <div className="report-summary"><div className="report-stat"><span>Activities in range</span><strong>{report.summary.activityCount}</strong></div><div className="report-stat"><span>Alerts in range</span><strong>{report.summary.alertCount}</strong></div><div className="report-stat"><span>Incidents in range</span><strong>{report.summary.incidentCount}</strong></div><div className="report-stat"><span>Known devices</span><strong>{report.summary.deviceCount}</strong></div></div>
      <Panel title="Generated report" subtitle={`${columns.length ? report.total : 0} ${type} records returned · ${new Date(report.start).toLocaleDateString()} – ${new Date(report.end).toLocaleDateString()}`} actions={<button className="primary-button" onClick={exportCsv} disabled={!report.rows?.length}>Export CSV</button>}>
        <div className="table-container"><table className="reports-table"><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{report.rows?.length ? report.rows.map((row) => <tr key={row._id}>{getCells(row).map((cell, index) => <td key={`${row._id}-${index}`}>{cell ?? "—"}</td>)}</tr>) : <tr><td colSpan={columns.length} className="devices-empty">No {type} records in this report.</td></tr>}</tbody></table></div>
      </Panel>
      {type === "activities" ? <Panel title="Daily activity volume" subtitle="Counts grouped by event date"><div className="risk-trend">{report.activityTrend.map((item) => <div className="trend-row" key={item._id}><span>{item._id}</span><div className="trend-bar"><div className="trend-value" style={{ width: `${Math.max(0, item.count / Math.max(1, ...report.activityTrend.map((day) => day.count)) * 100)}%` }}>{item.count}</div></div></div>)}</div></Panel> : null}
    </> : null}
  </div></main></div>;
}

export default Reports;
