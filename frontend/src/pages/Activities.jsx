import { useEffect, useMemo, useState } from "react";

import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { getActivities } from "../services/api";

function Activities() {

  const [activities, setActivities] = useState([]);
  const [search, setSearch] = useState("");
  const [userFilter, setUserFilter] = useState("All Users");
  const [activityFilter, setActivityFilter] = useState("All Activities");
  const [riskFilter, setRiskFilter] = useState("All Risk Levels");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ==========================================
  // FETCH ACTIVITIES
  // ==========================================

  useEffect(() => {

    let active = true;
    async function loadActivities(initial = false) {

      try {

        if (initial) setLoading(true);
        setError("");

        const response = await getActivities();

        /*
          Backend may return:
          { activities: [...] }

          or directly:
          [...]
        */

        const activityData =
          Array.isArray(response)
            ? response
            : response.activities || response.data || [];

        if (active) setActivities(activityData);

      } catch (error) {

        console.error(
          "Failed to load activities:",
          error
        );

        if (active) setError(error.message);

      } finally {

        if (active && initial) setLoading(false);
      }
    }

    loadActivities(true);
    const refresh = window.setInterval(() => loadActivities(), 5000);
    return () => {
      active = false;
      window.clearInterval(refresh);
    };

  }, []);


  // ==========================================
  // FORMAT ACTIVITY
  // ==========================================

  function formatActivity(activity) {

    const type =
      activity.activityType ||
      activity.type ||
      "system";

    const action =
      activity.action ||
      "Unknown activity";

    let activityName = action;

    if (action === "application_started") {
      activityName = "Application Started";
    }
    else if (action === "user_login") {
      activityName = "Login";
    }
    else if (action === "user_logout") {
      activityName = "Logout";
    }
    else if (action === "file_created") {
      activityName = "File Created";
    }
    else if (action === "file_modified") {
      activityName = "File Modified";
    }
    else if (action === "file_deleted") {
      activityName = "File Deleted";
    }
    else if (action === "file_moved") {
      activityName = "File Moved";
    }
    else if (action === "device_connected") {
      activityName = "USB Connected";
    }
    else if (action === "device_disconnected") {
      activityName = "USB Disconnected";
    }

    return {
      ...activity,
      displayType: type,
      displayActivity: activityName
    };
  }


  // ==========================================
  // FILTER OPTIONS
  // ==========================================

  const users = useMemo(() => {

    const names = activities
      .map((activity) => {

        if (activity.userId?.name) {
          return activity.userId.name;
        }

        if (activity.username) {
          return activity.username;
        }

        if (activity.details?.username) {
          return activity.details.username;
        }

        return activity.userId || null;
      })
      .filter(Boolean);

    return [...new Set(names)];

  }, [activities]);


  // ==========================================
  // FILTER ACTIVITIES
  // ==========================================

  const filteredActivities = useMemo(() => {

    return activities
      .map(formatActivity)
      .filter((activity) => {

        // Search
        const searchText = search.toLowerCase();

        const searchableText = `
          ${activity.displayActivity}
          ${activity.activityType || ""}
          ${activity.action || ""}
          ${activity.details?.file_name || ""}
          ${activity.details?.file_path || ""}
          ${activity.details?.process_name || ""}
          ${activity.details?.username || ""}
        `.toLowerCase();

        if (
          searchText &&
          !searchableText.includes(searchText)
        ) {
          return false;
        }


        // User filter
        if (userFilter !== "All Users") {

          const username =
            activity.userId?.name ||
            activity.username ||
            activity.details?.username ||
            activity.userId;

          if (username !== userFilter) {
            return false;
          }
        }


        // Activity filter
        if (
          activityFilter !== "All Activities" &&
          activity.displayActivity !== activityFilter
        ) {
          return false;
        }


        // Risk filter
        if (riskFilter !== "All Risk Levels") {

          const risk =
            activity.riskLevel ||
            activity.risk ||
            "Unscored";

          if (risk !== riskFilter) {
            return false;
          }
        }

        return true;
      });

  }, [
    activities,
    search,
    userFilter,
    activityFilter,
    riskFilter
  ]);


  // ==========================================
  // TIME FORMAT
  // ==========================================

  function formatTime(activity) {

    const date =
      activity.timestamp ||
      activity.createdAt ||
      activity.time;

    if (!date) {
      return "-";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return date;
    }

    return parsedDate.toLocaleString();
  }


  // ==========================================
  // USER
  // ==========================================

  function getUsername(activity) {

    return (
      activity.userId?.name ||
      activity.username ||
      activity.details?.username ||
      activity.userId ||
      "Unknown"
    );
  }


  // ==========================================
  // DEVICE
  // ==========================================

  function getDevice(activity) {

    return (
      activity.deviceId ||
      activity.device?.name ||
      activity.details?.device ||
      "INSIDEX-PC"
    );
  }


  // ==========================================
  // RESOURCE
  // ==========================================

  function getResource(activity) {

    const details = activity.details || {};

    return (
      details.file_name ||
      details.file_path ||
      details.process_name ||
      details.mountpoint ||
      details.device ||
      "-"
    );
  }


  // ==========================================
  // RESULT
  // ==========================================

  function getResult(activity) {
    return activity._id ? "Recorded" : "—";
  }


  // ==========================================
  // RISK
  // ==========================================

  function getRisk(activity) {

    return (
      activity.riskLevel ||
      activity.risk ||
      "Unscored"
    );
  }


  // ==========================================
  // RISK CSS
  // ==========================================

  function getRiskClass(risk) {

    switch (risk) {

      case "Critical":
        return "risk-critical";

      case "High":
        return "risk-high";

      case "Medium":
        return "risk-medium";

      case "Unscored":
        return "risk-unscored";

      default:
        return "risk-low";
    }
  }


  return (
    <div>

      <Sidebar />

      <main>

        <Navbar />

        <div className="page-content">

          <h1>Activities</h1>

          <p>
            Monitor user activities and security events
          </p>


          {/* Filters */}

          <div className="activity-filters">

            <input
              type="text"
              className="search-input"
              placeholder="Search activities..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />


            <select
              className="filter-select"
              value={userFilter}
              onChange={(event) =>
                setUserFilter(event.target.value)
              }
            >

              <option>
                All Users
              </option>

              {users.map((user) => (

                <option
                  key={user}
                  value={user}
                >
                  {user}
                </option>

              ))}

            </select>


            <select
              className="filter-select"
              value={activityFilter}
              onChange={(event) =>
                setActivityFilter(event.target.value)
              }
            >

              <option>
                All Activities
              </option>

              <option>
                Login
              </option>

              <option>
                Logout
              </option>

              <option>
                Application Started
              </option>

              <option>
                File Created
              </option>

              <option>
                File Modified
              </option>

              <option>
                File Deleted
              </option>

              <option>
                File Moved
              </option>

              <option>
                USB Connected
              </option>

              <option>
                USB Disconnected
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
                Low
              </option>

              <option>
                Medium
              </option>

              <option>
                High
              </option>

              <option>
                Critical
              </option>

              <option>
                Unscored
              </option>

            </select>

          </div>


          {/* Activity panel */}

          <div className="activities-panel">

            <div className="activities-header">

              <div>
                <h2>Activity Logs</h2>

                <p>
                  {filteredActivities.length} activities
                </p>
              </div>

              <button className="secondary-button">
                Export
              </button>

            </div>


            {/* Loading */}

            {loading && (

              <div className="table-container">
                <p>
                  Loading activities from MongoDB...
                </p>
              </div>

            )}


            {/* Error */}

            {!loading && error && (

              <div className="table-container">

                <p>
                  Failed to load activities: {error}
                </p>

              </div>

            )}


            {/* Table */}

            {!loading && !error && (

              <div className="table-container">

                <table className="activities-table">

                  <thead>

                    <tr>

                      <th>Time</th>
                      <th>User</th>
                      <th>Device</th>
                      <th>Activity</th>
                      <th>Resource</th>
                      <th>Result</th>
                      <th>Risk</th>

                    </tr>

                  </thead>


                  <tbody>

                    {filteredActivities.length === 0 ? (

                      <tr>

                        <td
                          colSpan="7"
                          style={{
                            textAlign: "center",
                            padding: "30px"
                          }}
                        >
                          No activities found
                        </td>

                      </tr>

                    ) : (

                      filteredActivities.map(
                        (activity, index) => {

                          const risk =
                            getRisk(activity);

                          return (

                            <tr
                              key={
                                activity._id ||
                                activity.id ||
                                index
                              }
                            >

                              <td>
                                {formatTime(activity)}
                              </td>

                              <td>
                                {getUsername(activity)}
                              </td>

                              <td>
                                {getDevice(activity)}
                              </td>

                              <td>
                                {activity.displayActivity}
                              </td>

                              <td>
                                {getResource(activity)}
                              </td>

                              <td>

                                <span
                                  className="result-recorded"
                                >
                                  {getResult(activity)}
                                </span>

                              </td>

                              <td>

                                <span
                                  className={
                                    getRiskClass(risk)
                                  }
                                >
                                  {risk}
                                </span>

                              </td>

                            </tr>

                          );

                        }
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

export default Activities;
