import { Link, useLocation } from "react-router-dom";
import { readSignedInUser } from "./AuthGuard";

const pageNames = {
  "/admin": "Security overview",
  "/employee": "My monitoring overview",
  "/users": "Employee management",
  "/user-details": "Employee details",
  "/devices": "Device monitoring",
  "/activities": "Activity log",
  "/risk-analysis": "Risk analysis",
  "/user-behavior": "User behavior",
  "/alerts": "Security alerts",
  "/incidents": "Incident investigations",
  "/reports": "Reports",
  "/profile": "My profile",
  "/settings": "Settings",
};

function Navbar() {
  const user = readSignedInUser();
  const location = useLocation();
  const initials = user?.name?.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "U";
  const workspace = user?.role === "admin" ? "ADMIN WORKSPACE" : "EMPLOYEE WORKSPACE";

  return <header className="navbar">
    <div className="navbar-heading">
      <span className="navbar-eyebrow">{workspace}</span>
      <h2>{pageNames[location.pathname] || "Security console"}</h2>
    </div>
    <div className="navbar-user">
      <div className="user-info"><strong>{user?.name || "Signed-in user"}</strong><span>{user?.role === "admin" ? "Administrator" : "Employee"}</span></div>
      <details className="navbar-account-menu">
        <summary aria-label="Open account menu"><span className="user-avatar">{initials}</span></summary>
        <div className="navbar-account-dropdown">
          <div className="navbar-dropdown-user"><strong>{user?.name || "Signed-in user"}</strong><small>{user?.email || (user?.role === "admin" ? "Administrator" : "Employee")}</small></div>
          <Link to="/profile">Profile</Link>
          <Link to="/settings">Settings</Link>
        </div>
      </details>
    </div>
  </header>;
}

export default Navbar;
