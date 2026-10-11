import { useCallback, useEffect, useState } from "react";
import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { getMyDashboard } from "../services/api";

function EmployeeDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await getMyDashboard(1);
      setDashboard((current) => {
        if (!current) return result;
        const firstPageIds = new Set(result.activities.map((item) => item._id));
        const olderPages = current.activities.filter((item) => !firstPageIds.has(item._id));
        return { ...result, activities: [...result.activities, ...olderPages] };
      });
      setError("");
    } catch (loadError) { setError(loadError.message); }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const loadMore = async () => {
    if (!dashboard?.pagination?.hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await getMyDashboard(dashboard.pagination.page + 1);
      setDashboard((current) => ({
        ...current,
        activities: [...current.activities, ...result.activities.filter((item) => !current.activities.some((existing) => existing._id === item._id))],
        pagination: result.pagination,
      }));
    } catch (loadError) { setError(loadError.message); }
    finally { setLoadingMore(false); }
  };

  const activityName = (activity) => `${activity.activityType || "Activity"}: ${(activity.action || "event").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}`;
  const resourceName = (activity) => activity.details?.file_name || activity.details?.file_path || activity.details?.process_name || activity.details?.device_name || "—";
  const riskClass = (level = "Low") => `risk-${level.toLowerCase()}`;

  return <div><Sidebar /><main><Navbar /><div className="page-content employee-page">
    <div className="employee-heading"><div><h1>My Dashboard</h1><p>{dashboard ? `Your activity and monitoring overview, ${dashboard.user.name}.` : "Your personal activity and monitoring overview."}</p></div><span className="employee-scope">Personal view</span></div>
    {error ? <p role="alert" className="employee-error">Could not load your monitoring data: {error}</p> : null}
    {!dashboard && !error ? <div className="details-panel"><p>Loading your monitoring data…</p></div> : null}
    {dashboard ? <>
      <section className="employee-stats" aria-label="Your monitoring statistics">
        <div className="employee-stat"><span>Activities recorded</span><strong>{dashboard.stats.totalActivities}</strong><small>All recorded events</small></div>
        <div className="employee-stat"><span>Last 24 hours</span><strong>{dashboard.stats.last24Hours}</strong><small>{dashboard.stats.last7Days} over the last 7 days</small></div>
        <div className="employee-stat"><span>Monitored devices</span><strong>{dashboard.stats.deviceCount}</strong><small>{dashboard.stats.onlineDevices} currently online</small></div>
        <div className="employee-stat"><span>Risk indicator</span><strong className={riskClass(dashboard.stats.riskLevel)}>{dashboard.stats.riskLevel}</strong><small>{dashboard.stats.riskScore}/100 · last {dashboard.stats.riskPeriodDays} days</small></div>
      </section>

      <section className="employee-panels">
        <div className="details-panel employee-device-panel"><h2>My devices</h2>
          {dashboard.devices.length ? dashboard.devices.map((device) => <div className="details-row" key={device._id}>
            <span>{device.name}<small>{device.operatingSystem} · Last check-in {device.lastSeen ? new Date(device.lastSeen).toLocaleString() : "Not yet seen"}</small></span>
            <span className={device.status === "online" ? "device-online" : "device-offline"}>{device.status === "online" ? "Online" : "Offline"}</span>
          </div>) : <p>No monitoring agent has checked in to your account yet.</p>}
        </div>
        <div className="details-panel employee-review-panel"><h2>Activity indicators</h2>
          <p className="employee-note">These rule-based indicators identify events that may need review. They are not a conclusion that wrongdoing occurred.</p>
          {dashboard.stats.riskReasons.length ? <ul>{dashboard.stats.riskReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : <p>No review indicators were found in your recent risk window.</p>}
          <div className="employee-alert-count">Active alerts on your account <strong>{dashboard.stats.activeAlerts}</strong></div>
        </div>
      </section>

      <section className="details-panel employee-activity-panel"><div className="employee-activity-heading"><div><h2>My activity history</h2><p>{dashboard.pagination.total} recorded events · newest first</p></div><span>Updated {new Date(dashboard.calculatedAt).toLocaleTimeString()}</span></div>
        <div className="table-container"><table className="user-activity-table"><thead><tr><th>Time</th><th>Device</th><th>Activity</th><th>Resource</th><th>Review indicator</th></tr></thead><tbody>
          {dashboard.activities.length ? dashboard.activities.map((activity) => <tr key={activity._id}>
            <td>{new Date(activity.timestamp).toLocaleString()}</td><td>{activity.deviceId}</td><td>{activityName(activity)}</td><td>{resourceName(activity)}</td>
            <td>{activity.reviewReasons?.length ? <span className="employee-event-review" title={activity.reviewReasons.join(", ")}>{activity.reviewReasons.join(" · ")}</span> : <span className="employee-event-normal">No indicator</span>}</td>
          </tr>) : <tr><td colSpan="5">No activity has been recorded for your account.</td></tr>}
        </tbody></table></div>
        {dashboard.pagination.hasMore ? <button className="secondary-button employee-load-more" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load older activity"}</button> : null}
      </section>
    </> : null}
  </div></main></div>;
}

export default EmployeeDashboard;
