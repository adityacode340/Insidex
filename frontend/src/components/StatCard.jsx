function StatCard({ label, value, description }) {
  return (
    <div className="dashboard-card">
      <span>{label}</span>

      <strong>{value}</strong>

      {description && (
        <small>{description}</small>
      )}
    </div>
  );
}

export default StatCard;