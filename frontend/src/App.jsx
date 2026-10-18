import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "./components/AuthGuard";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import EmployeeDashboard from "./pages/EmployeeDashboard";
import Users from "./pages/Users";
import UserDetails from "./pages/UserDetails";
import Devices from "./pages/Devices";
import Activities from "./pages/Activities";
import RiskAnalysis from "./pages/RiskAnalysis";
import UserBehavior from "./pages/UserBehavior";
import Alerts from "./pages/Alerts";
import Incidents from "./pages/Incidents";
import Reports from "./pages/Reports";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";

const adminPage = (page) => <RequireAuth role="admin">{page}</RequireAuth>;

function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={adminPage(<Dashboard />)} />
        <Route path="/employee" element={<RequireAuth role="employee"><EmployeeDashboard /></RequireAuth>} />
        <Route path="/users" element={adminPage(<Users />)} />
        <Route path="/user-details" element={adminPage(<UserDetails />)} />
        <Route path="/devices" element={adminPage(<Devices />)} />
        <Route path="/activities" element={adminPage(<Activities />)} />
        <Route path="/risk-analysis" element={adminPage(<RiskAnalysis />)} />
        <Route path="/user-behavior" element={adminPage(<UserBehavior />)} />
        <Route path="/alerts" element={adminPage(<Alerts />)} />
        <Route path="/incidents" element={adminPage(<Incidents />)} />
        <Route path="/reports" element={adminPage(<Reports />)} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}

export default App;
