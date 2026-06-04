import React from 'react';

interface SparkSkeletonProps {
  type?: 'text' | 'heading' | 'card' | 'circle' | 'metric-grid' | 'page';
  width?: string;
  height?: string;
  className?: string;
}

export function SparkSkeleton({ type = 'text', width, height, className }: SparkSkeletonProps) {
  if (type === 'metric-grid') {
    return (
      <div className="spark-metric-grid">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="spark-skeleton spark-skeleton-card" />
        ))}
      </div>
    );
  }

  if (type === 'page') {
    return (
      <section className="page-stack">
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="spark-skeleton spark-skeleton-text w-40" />
          <div className="spark-skeleton spark-skeleton-heading" />
          <div className="spark-skeleton spark-skeleton-text" />
        </div>
        <div className="spark-skeleton spark-skeleton-card" style={{ height: 140 }} />
        <div className="spark-metric-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="spark-skeleton spark-skeleton-card" />
          ))}
        </div>
      </section>
    );
  }

  const cls = `spark-skeleton spark-skeleton-${type}${className ? ` ${className}` : ''}`;
  return <div className={cls} style={{ width, height }} />;
}

export function PageSkeleton() {
  return <SparkSkeleton type="page" />;
}
