import { Link, useNavigate } from "react-router-dom";
import { readSignedInUser } from "./AuthGuard";

function Sidebar() {
  const navigate = useNavigate();
  const user = readSignedInUser();

  function handleLogout() {
    localStorage.removeItem("insidexToken");
    localStorage.removeItem("insidexUser");
    navigate("/login", { replace: true });
  }

  return (
    <div className="sidebar">
      <h2>INSIDEX</h2>

      <nav>
        {user?.role === "admin" ? <>
          <Link to="/admin">Dashboard</Link>
          <Link to="/users">Users</Link>
          <Link to="/devices">Devices</Link>
          <Link to="/activities">Activities</Link>
          <Link to="/risk-analysis">Risk Analysis</Link>
          <Link to="/user-behavior">User Behavior</Link>
          <Link to="/alerts">Alerts</Link>
          <Link to="/incidents">Incidents</Link>
          <Link to="/reports">Reports</Link>
        </> : <Link to="/employee">My Dashboard</Link>}
        <button type="button" className="sidebar-logout" onClick={handleLogout}>Log out</button>
      </nav>
    </div>
  );
}

export default Sidebar;
