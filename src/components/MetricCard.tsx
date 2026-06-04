import React from 'react';

type MetricVariant = 'blue' | 'teal' | 'emerald' | 'amber';

interface MetricCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  variant?: MetricVariant;
}

export function MetricCard({
  label,
  value,
  hint,
  icon,
  variant = 'blue',
}: MetricCardProps) {
  return (
    <article className="metric-card">
      {icon && (
        <div className={`mc-icon mc-${variant}`}>{icon}</div>
      )}
      <p>{label}</p>
      <strong>{value}</strong>
      {hint ? <span>{hint}</span> : null}
    </article>
  );
}
