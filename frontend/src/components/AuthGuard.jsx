import { Navigate } from "react-router-dom";

export function readSignedInUser() {
  try {
    return JSON.parse(localStorage.getItem("insidexUser") || "null");
  } catch {
    return null;
  }
}

export function RequireAuth({ role, children }) {
  const user = readSignedInUser();
  if (!localStorage.getItem("insidexToken") || !user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/employee"} replace />;
  }
  return children;
}

export function DashboardRedirect() {
  const user = readSignedInUser();
  if (!localStorage.getItem("insidexToken") || !user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "admin" ? "/admin" : "/employee"} replace />;
}
