function RiskBadge({ level }) {
  const className = `risk-${level.toLowerCase()}`;

  return (
    <span className={className}>
      {level}
    </span>
  );
}

export default RiskBadge;