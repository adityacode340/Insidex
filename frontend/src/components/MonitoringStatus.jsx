import { Link } from "react-router-dom";

export default function MonitoringStatus({ online = 0, total = 0, employee = false }) {
  const connected = online > 0;
  const title = total === 0
    ? "No monitoring agent has checked in yet"
    : connected
      ? employee ? "Your monitoring agent is connected" : "Monitoring agent connected"
      : employee ? "Your monitoring agent is not checking in" : "No monitoring agents are checking in";
  const description = employee
    ? connected
      ? "Activity data is being received from your signed-in InsideX agent."
      : "To see your recent activity here, start the InsideX agent on your computer and sign in with your employee account."
    : `${online} of ${total} device${total === 1 ? "" : "s"} checked in within the last 2 minutes. A device is online while its agent checks in; the agent sends a check-in every few seconds.`;

  return <section className={`monitoring-status ${connected ? "is-connected" : "is-disconnected"}`} aria-live="polite">
    <span className="monitoring-status-dot" aria-hidden="true" />
    <div className="monitoring-status-copy">
      <strong>{title}</strong>
      <span>{description}</span>
    </div>
    {!employee ? <Link to="/devices">View devices</Link> : null}
  </section>;
}
