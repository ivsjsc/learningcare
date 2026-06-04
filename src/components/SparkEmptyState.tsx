import React, { ReactNode } from 'react';

interface SparkEmptyStateProps {
  icon?: ReactNode;
  iconBg?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function SparkEmptyState({
  icon,
  iconBg = 'var(--c-primary-bg)',
  title,
  description,
  action,
}: SparkEmptyStateProps) {
  return (
    <article className="spark-empty">
      {icon && (
        <div className="empty-icon" style={{ background: iconBg }}>
          {icon}
        </div>
      )}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </article>
  );
}
