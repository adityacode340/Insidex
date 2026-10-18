import { NavLink } from "react-router-dom";

const sections = [
  { to: "/alerts", label: "Alerts" },
  { to: "/incidents", label: "Incidents" },
  { to: "/risk-analysis", label: "Risk Analysis" },
  { to: "/user-behavior", label: "User Behavior" },
];

export default function SecurityCenterNav() {
  return <nav className="security-center-nav" aria-label="Security Center sections">
    {sections.map((section) => <NavLink key={section.to} to={section.to} className={({ isActive }) => isActive ? "security-center-tab active" : "security-center-tab"}>
      {section.label}
    </NavLink>)}
  </nav>;
}
