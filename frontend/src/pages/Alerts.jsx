import { useEffect, useState } from "react";

import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { getAlerts, updateAlertStatus } from "../services/api";

function Alerts() {

  const [alerts, setAlerts] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] =
    useState("All Status");

  const [riskFilter, setRiskFilter] =
    useState("All Risk Levels");
  const [updatingId, setUpdatingId] = useState("");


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

  async function changeStatus(alertId, status) {
    setUpdatingId(alertId);
    try {
      const result = await updateAlertStatus(alertId, status);
      setAlerts((current) => current.map((alert) => alert._id === alertId ? result.alert : alert));
    } catch (error) {
      setError(error.message);
    } finally {
      setUpdatingId("");
    }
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

          <p>
            Monitor and investigate security alerts
          </p>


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

                    </tr>

                  </thead>


                  <tbody>

                    {filteredAlerts.length === 0 ? (

                      <tr>

                        <td
                          colSpan="6"
                          style={{
                            textAlign: "center",
                            padding: "30px"
                          }}
                        >
                          No alerts found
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
                                onChange={(event) => changeStatus(alert._id, event.target.value)}
                              >
                                <option value="active">Active</option>
                                <option value="reviewed">Reviewed</option>
                                <option value="resolved">Resolved</option>
                              </select>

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

      </main>

    </div>
  );
}

export default Alerts;
