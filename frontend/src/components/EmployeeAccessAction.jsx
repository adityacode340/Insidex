import { useState } from "react";
import { updateEmployeeAccess } from "../services/api";

function EmployeeAccessAction({ employee, context = {}, onUpdated, compact = false }) {
  const id = typeof employee === "string" ? employee : employee?._id || employee?.id;
  const name = typeof employee === "object" ? employee?.name || employee?.email || "this employee" : "this employee";
  const status = typeof employee === "object" ? employee?.status || "active" : "active";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function changeAccess() {
    if (!id) return;
    const suspended = status !== "suspended";
    const reason = suspended
      ? window.prompt(`Reason for suspending ${name}'s InsideX access (required):`)
      : window.prompt(`Optional note for restoring ${name}'s access:`, "Investigation reviewed");
    if (reason === null) return;
    if (suspended && !reason.trim()) {
      setError("Enter a reason before suspending access.");
      return;
    }
    const action = suspended ? "suspend" : "restore";
    const impact = suspended
      ? "They will be unable to sign in or upload monitoring data. Their existing records will be kept."
      : "They will be able to sign in and upload monitoring data again.";
    if (!window.confirm(`Confirm ${action} for ${name}? ${impact}`)) return;
    setBusy(true);
    setError("");
    try {
      const result = await updateEmployeeAccess(id, suspended ? "suspended" : "active", reason.trim(), context);
      onUpdated?.(result.user);
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!id) return <span title="Employee account is unavailable">No account</span>;
  return <span className="employee-access-action">
    <button type="button" className={status === "suspended" ? "secondary-button" : "danger-button"} disabled={busy} onClick={changeAccess}>
      {busy ? "Updating…" : status === "suspended" ? "Restore access" : compact ? "Suspend" : "Suspend access"}
    </button>
    {error ? <small role="alert">{error}</small> : null}
  </span>;
}

export default EmployeeAccessAction;
