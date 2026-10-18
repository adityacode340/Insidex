import "../App.css";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DEFAULT_API_BASE_URL, login, saveApiBaseUrl } from "../services/api";

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("employee");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [backendUrl, setBackendUrl] = useState(localStorage.getItem("insidexApiBaseUrl") || DEFAULT_API_BASE_URL);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      saveApiBaseUrl(backendUrl);
      const result = await login(email, password, role);
      localStorage.setItem("insidexToken", result.token);
      localStorage.setItem("insidexUser", JSON.stringify(result.user));
      navigate(result.user.role === "admin" ? "/admin" : "/employee", { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>INSIDEX</h1>

        <p className="login-subtitle">
          Intelligent Insider Threat Detection System
        </p>

        <fieldset className="login-role-picker">
          <legend>Sign in as</legend>
          <div role="group" aria-label="Choose account type">
            <button type="button" className={role === "admin" ? "selected" : ""} aria-pressed={role === "admin"} onClick={() => setRole("admin")}>Admin</button>
            <button type="button" className={role === "employee" ? "selected" : ""} aria-pressed={role === "employee"} onClick={() => setRole("employee")}>Employee</button>
          </div>
        </fieldset>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="login-backend">Backend server URL</label>
            <input id="login-backend" type="url" value={backendUrl} onChange={(event) => setBackendUrl(event.target.value)} placeholder="http://localhost:5000/api" required />
            <small>For another computer, use the backend laptop’s address, such as http://192.168.1.20:5000/api.</small>
          </div>

          <div className="form-group">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              placeholder="Enter email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          <button type="submit" className="login-button" disabled={loading}>
            {loading ? "Signing in…" : `Login as ${role === "admin" ? "Admin" : "Employee"}`}
          </button>
        </form>

        {error ? <p role="alert" className="login-error">{error}</p> : null}

        <p className="login-info">
          Secure Security Monitoring Console
        </p>
      </div>
    </div>
  );
}

export default Login;
