import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { readSignedInUser } from "./AuthGuard";

const adminSections = [
  { to: "/admin", label: "Dashboard", icon: "OV", paths: ["/admin"] },
  { to: "/users", label: "Employees", icon: "PE", paths: ["/users", "/user-details"] },
  { to: "/devices", label: "Devices", icon: "DV", paths: ["/devices"] },
  { to: "/activities", label: "Activity", icon: "AC", paths: ["/activities"] },
  { to: "/risk-analysis", label: "Security Center", icon: "SC", paths: ["/risk-analysis", "/user-behavior", "/alerts", "/incidents"] },
  { to: "/reports", label: "Reports", icon: "RP", paths: ["/reports"] },
];

function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("insidexSidebarCollapsed") === "true");
  const user = readSignedInUser();
  const initials = user?.name?.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "U";

  function handleLogout() {
    localStorage.removeItem("insidexToken");
    localStorage.removeItem("insidexUser");
    navigate("/login", { replace: true });
  }

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current;
      localStorage.setItem("insidexSidebarCollapsed", String(next));
      return next;
    });
  }

  return <aside className={`sidebar${collapsed ? " is-collapsed" : ""}`}>
    <div className="sidebar-brand">
      <span className="sidebar-brand-mark">IX</span>
      <span className="sidebar-brand-copy"><strong>INSIDEX</strong><small>THREAT MONITOR</small></span>
      <button type="button" className="sidebar-toggle" onClick={toggleSidebar} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
        <span aria-hidden="true">{collapsed ? "›" : "‹"}</span>
      </button>
    </div>

    <div className="sidebar-section-label">WORKSPACE</div>
    <nav aria-label="Main navigation">
      {user?.role === "admin" ? adminSections.map((section) => <NavLink
        key={section.to}
        to={section.to}
        className={`sidebar-link ${section.paths.includes(location.pathname) ? "active" : ""}`}
        title={collapsed ? section.label : undefined}
      ><span className="sidebar-nav-icon">{section.icon}</span><span className="sidebar-link-label">{section.label}</span>{section.label === "Security Center" ? <span className="sidebar-chevron">›</span> : null}</NavLink>) : <NavLink to="/employee" title={collapsed ? "My Dashboard" : undefined} className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
        <span className="sidebar-nav-icon">MY</span><span className="sidebar-link-label">My Dashboard</span>
      </NavLink>}
    </nav>

    <div className="sidebar-footer">
      <div className="sidebar-account"><span className="sidebar-account-avatar" title={collapsed ? user?.name : undefined}>{initials}</span><span><strong>{user?.name || "Signed-in user"}</strong><small>{user?.role === "admin" ? "Administrator" : "Employee"}</small></span></div>
      <button type="button" className="sidebar-logout" onClick={handleLogout} title={collapsed ? "Log out" : undefined}><span aria-hidden="true">↗</span><span className="sidebar-logout-label">Log out</span></button>
    </div>
  </aside>;
}

export default Sidebar;
