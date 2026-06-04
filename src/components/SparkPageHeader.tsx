import React, { ReactNode } from 'react';

interface SparkPageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function SparkPageHeader({ eyebrow, title, subtitle, action }: SparkPageHeaderProps) {
  return (
    <div className="spark-page-header" style={action ? { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' } : undefined}>
      <div>
        {eyebrow && <span className="spark-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
