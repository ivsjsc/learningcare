import React from 'react';

type MetricVariant = 'blue' | 'teal' | 'emerald' | 'amber' | 'rose' | 'info';

interface MetricCardProps {
  label: string;
  value: string | number;
  hint?: string | null;
  icon?: React.ReactNode;
  variant?: MetricVariant;
  onClick?: () => void;
}

export function MetricCard({
  label,
  value,
  hint,
  icon,
  variant = 'blue',
  onClick,
}: MetricCardProps) {
  return (
    <article
      className="metric-card"
      onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {icon && (
        <div className={`mc-icon mc-${variant}`}>{icon}</div>
      )}
      <p>{label}</p>
      <strong>{value}</strong>
      {hint ? <span>{hint}</span> : null}
    </article>
  );
}
