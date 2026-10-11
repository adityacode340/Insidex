function Panel({ title, subtitle, children, actions }) {
  return (
    <div className="reusable-panel">
      <div className="reusable-panel-header">
        <div>
          <h2>{title}</h2>

          {subtitle && (
            <p>{subtitle}</p>
          )}
        </div>

        {actions && (
          <div className="reusable-panel-actions">
            {actions}
          </div>
        )}
      </div>

      <div className="reusable-panel-content">
        {children}
      </div>
    </div>
  );
}

export default Panel;