import { useEffect, useState } from "react";

import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { createIncident, deleteAlert, getAlerts, updateAlertStatus } from "../services/api";
import SecurityCenterNav from "../components/SecurityCenterNav";
import EmployeeAccessAction from "../components/EmployeeAccessAction";

function Alerts() {

  const [alerts, setAlerts] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] =
    useState("All Status");

  const [riskFilter, setRiskFilter] =
    useState("All Risk Levels");
  const [updatingId, setUpdatingId] = useState("");
  const [resolveTarget, setResolveTarget] = useState(null);
  const [notice, setNotice] = useState("");


  // ==========================================
  // LOAD ALERTS
  // ==========================================

  useEffect(() => {

    let loadedOnce = false;

    async function loadAlerts() {

      try {

        if (!loadedOnce) setLoading(true);
        setError("");

        const response = await getAlerts();

        const alertData =
          Array.isArray(response)
            ? response
            : response.alerts || response.data || [];

        setAlerts(alertData);

      } catch (error) {

        console.error(
          "Failed to load alerts:",
          error
        );

        setError(error.message);

      } finally {

        setLoading(false);
        loadedOnce = true;
      }
    }

    loadAlerts();
    const refresh = window.setInterval(loadAlerts, 15000);
    return () => window.clearInterval(refresh);

  }, []);

  async function changeStatus(alertId, status, resetRiskScore = false) {
    setUpdatingId(alertId);
    setError("");
    try {
      const result = await updateAlertStatus(alertId, status, resetRiskScore);
      setAlerts((current) => current.map((alert) => alert._id === alertId ? result.alert : alert));
      setNotice(result.message || "Alert status updated.");
      setResolveTarget(null);
    } catch (error) {
      setError(error.message);
    } finally {
      setUpdatingId("");
    }
  }

  async function openIncident(alert) {
    const userId = typeof alert.userId === "string" ? alert.userId : alert.userId?._id;
    if (!userId) { setError("The employee account for this alert is unavailable."); return; }
    setUpdatingId(alert._id);
    setError("");
    try {
      const result = await createIncident({
        title: `${alert.riskLevel || "Security"} alert review`,
        description: (alert.reasons || []).join("; ") || "Administrator follow-up for an elevated activity alert.",
        userId,
        alertId: alert._id,
        severity: alert.riskLevel || "Medium",
      });
      setAlerts((current) => current.map((item) => item._id === alert._id
        ? { ...item, incident: result.incident, status: "reviewed" }
        : item));
    } catch (createError) {
      setError(createError.message);
      if (createError.message.includes("already linked")) {
        try {
          const refreshed = await getAlerts();
          setAlerts(refreshed.alerts || []);
        } catch { /* Keep the original workflow error visible. */ }
      }
    } finally {
      setUpdatingId("");
    }
  }

  async function removeAlert(alert) {
    const employee = getUser(alert);
    if (!window.confirm(`Permanently delete the alert for ${employee}? Existing events will not recreate it; a new event can raise a fresh alert if the score remains elevated.`)) return;
    setUpdatingId(alert._id);
    try {
      await deleteAlert(alert._id);
      setAlerts((current) => current.filter((item) => item._id !== alert._id));
      setError("");
    } catch (deleteError) { setError(deleteError.message); }
    finally { setUpdatingId(""); }
  }


  // ==========================================
  // FILTER
  // ==========================================

  const filteredAlerts = alerts.filter((alert) => {

    if (
      statusFilter !== "All Status" &&
      alert.status !== statusFilter.toLowerCase()
    ) {
      return false;
    }

    if (
      riskFilter !== "All Risk Levels" &&
      alert.riskLevel !== riskFilter
    ) {
      return false;
    }

    return true;
  });


  // ==========================================
  // FORMAT DATE
  // ==========================================

  function formatDate(date) {

    if (!date) {
      return "-";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "-";
    }

    return parsedDate.toLocaleString();
  }


  // ==========================================
  // USER
  // ==========================================

  function getUser(alert) {

    if (alert.userId?.name) {
      return alert.userId.name;
    }

    if (alert.userId?.email) {
      return alert.userId.email;
    }

    if (typeof alert.userId === "string") {
      return alert.userId;
    }

    return "Unknown User";
  }


  // ==========================================
  // RISK CLASS
  // ==========================================

  function getRiskClass(level) {

    switch (level) {

      case "Critical":
        return "risk-critical";

      case "High":
        return "risk-high";

      case "Medium":
        return "risk-medium";

      default:
        return "risk-low";
    }
  }


  // ==========================================
  // STATUS CLASS
  // ==========================================

  function getStatusClass(status) {

    switch (status) {

      case "active":
        return "status-active";

      case "reviewed":
        return "status-reviewed";

      case "resolved":
        return "status-resolved";

      default:
        return "";
    }
  }


  return (
    <div>

      <Sidebar />

      <main>

        <Navbar />

        <div className="page-content">

          <h1>Alerts</h1>
          <SecurityCenterNav />

          <p>
            Review alerts raised by High or Critical risk scores or specific events such as removable-drive insertion. When resolving an alert, you can optionally reset future risk scoring while preserving the activity history.
          </p>

          {notice ? <p className="alert-success-note" role="status">{notice}</p> : null}


          {/* ==================================
              FILTERS
          ================================== */}

          <div className="activity-filters">

            <select
              className="filter-select"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
            >

              <option>
                All Status
              </option>

              <option>
                Active
              </option>

              <option>
                Reviewed
              </option>

              <option>
                Resolved
              </option>

            </select>


            <select
              className="filter-select"
              value={riskFilter}
              onChange={(event) =>
                setRiskFilter(event.target.value)
              }
            >

              <option>
                All Risk Levels
              </option>

              <option>
                Critical
              </option>

              <option>
                High
              </option>

              <option>
                Medium
              </option>

              <option>
                Low
              </option>

            </select>

          </div>


          {/* ==================================
              ALERT PANEL
          ================================== */}

          <div className="activities-panel">

            <div className="activities-header">

              <div>

                <h2>
                  Security Alerts
                </h2>

                <p>
                  {filteredAlerts.length} alerts
                </p>

              </div>

            </div>


            {/* Loading */}

            {loading && (

              <div className="table-container">

                <p>
                  Loading alerts from MongoDB...
                </p>

              </div>

            )}


            {/* Error */}

            {!loading && error && (

              <div className="table-container">

                <p>
                  Failed to load alerts: {error}
                </p>

              </div>

            )}


            {/* Data */}

            {!loading && !error && (

              <div className="table-container">

                <table className="activities-table">

                  <thead>

                    <tr>

                      <th>Time</th>

                      <th>User</th>

                      <th>Risk Score</th>

                      <th>Risk Level</th>

                      <th>Reason</th>

                      <th>Status</th>
                      <th>Actions</th>

                    </tr>

                  </thead>


                  <tbody>

                    {filteredAlerts.length === 0 ? (

                      <tr>

                        <td
                          colSpan="7"
                          style={{
                            textAlign: "center",
                            padding: "30px"
                          }}
                        >
                          {alerts.length === 0 ? "No alerts have been generated from monitored activity yet." : "No alerts match these filters."}
                        </td>

                      </tr>

                    ) : (

                      filteredAlerts.map(
                        (alert) => (

                          <tr
                            key={alert._id}
                          >

                            <td>
                              {formatDate(
                                alert.createdAt
                              )}
                            </td>

                            <td>
                              {getUser(alert)}
                            </td>


                            <td>
                              {alert.riskScore ?? "-"}
                            </td>


                            <td>

                              <span
                                className={
                                  getRiskClass(
                                    alert.riskLevel
                                  )
                                }
                              >
                                {alert.riskLevel}
                              </span>

                            </td>


                            <td>

                              {alert.reasons &&
                              alert.reasons.length > 0 ? (

                                <ul
                                  style={{
                                    margin: 0,
                                    paddingLeft: "18px"
                                  }}
                                >

                                  {alert.reasons.map(
                                    (reason, index) => (

                                      <li
                                        key={index}
                                      >
                                        {reason}
                                      </li>

                                    )
                                  )}

                                </ul>

                              ) : (
                                "Suspicious activity detected"
                              )}

                            </td>


                            <td>

                              <select
                                className={`filter-select ${getStatusClass(alert.status)}`}
                                aria-label={`Update alert status for ${getUser(alert)}`}
                                value={alert.status}
                                disabled={updatingId === alert._id}
                                onChange={(event) => {
                                  if (event.target.value === "resolved") setResolveTarget(alert);
                                  else changeStatus(alert._id, event.target.value);
                                }}
                              >
                                <option value="active">Active</option>
                                <option value="reviewed">Reviewed</option>
                                <option value="resolved">Resolved</option>
                              </select>

                            </td>

                            <td>
                              {alert.incident ? (
                                <a className="secondary-button" href="#/incidents" title={`${alert.incident.title} · ${alert.incident.status}`}>
                                  View {alert.incident.status}
                                </a>
                              ) : (
                                <button type="button" className="secondary-button" disabled={updatingId === alert._id} onClick={() => openIncident(alert)}>
                                  {updatingId === alert._id ? "Opening…" : "Open incident"}
                                </button>
                              )}
                              <EmployeeAccessAction employee={alert.userId} context={{ alertId: alert._id }} onUpdated={(user) => setAlerts((current) => current.map((item) => item._id === alert._id ? { ...item, userId: user } : item))} />
                              <button type="button" className="danger-button" disabled={updatingId === alert._id} onClick={() => removeAlert(alert)}>
                                {updatingId === alert._id ? "Working…" : "Delete"}
                              </button>
                            </td>

                          </tr>

                        )
                      )

                    )}

                  </tbody>

                </table>

              </div>

            )}

          </div>

        </div>

        {resolveTarget ? (
          <div className="resolve-alert-backdrop">
            <section className="resolve-alert-dialog" role="dialog" aria-modal="true" aria-labelledby="resolve-alert-title" aria-describedby="resolve-alert-description">
              <h2 id="resolve-alert-title">Resolve alert for {getUser(resolveTarget)}?</h2>
              <p id="resolve-alert-description">Choose whether this employee’s future risk score should start fresh. Existing activities and this alert remain in the audit history either way.</p>
              <div className="resolve-alert-options">
                <div><strong>Resolve only</strong><span>Keep recent activity in the normal seven-day risk calculation.</span></div>
                <div><strong>Resolve and reset score</strong><span>Start a new scoring window now. Earlier activity stays visible but no longer contributes to future risk scores.</span></div>
              </div>
              <div className="resolve-alert-actions">
                <button type="button" className="secondary-button" disabled={updatingId === resolveTarget._id} onClick={() => setResolveTarget(null)}>Cancel</button>
                <button type="button" className="secondary-button" disabled={updatingId === resolveTarget._id} onClick={() => changeStatus(resolveTarget._id, "resolved", false)}>{updatingId === resolveTarget._id ? "Resolving…" : "Resolve only"}</button>
                <button type="button" className="primary-button" disabled={updatingId === resolveTarget._id} onClick={() => changeStatus(resolveTarget._id, "resolved", true)}>{updatingId === resolveTarget._id ? "Resetting…" : "Resolve + reset score"}</button>
              </div>
            </section>
          </div>
        ) : null}

      </main>

    </div>
  );
}

export default Alerts;
