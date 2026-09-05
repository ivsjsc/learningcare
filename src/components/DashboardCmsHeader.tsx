import React from 'react';
import { ExternalLink } from 'lucide-react';
import { SparkPageHeader } from './SparkPageHeader';
import type { CmsDashboardContent } from '../types/learningcare';

type DashboardCmsHeaderProps = {
  eyebrow: string;
  fallbackTitle: string;
  fallbackSubtitle: string;
  content: CmsDashboardContent | null;
};

const text = (value: unknown) => String(value ?? '').trim();

function safeExternalUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Consumer rendering contract for CenterCare > LearningCare Portal >
 * "Nội dung Dashboard". Keep this mapping in one component so Parent and
 * Student dashboards cannot drift away from the CMS schema.
 */
export function DashboardCmsHeader({
  eyebrow,
  fallbackTitle,
  fallbackSubtitle,
  content,
}: DashboardCmsHeaderProps) {
  const title = text(content?.title) || fallbackTitle;
  const subtitle = text(content?.subtitle) || fallbackSubtitle;
  const description = text(content?.description);

  const primaryLabel = text(content?.primaryCtaLabel);
  const primaryUrl = safeExternalUrl(content?.primaryCtaUrl);
  const secondaryLabel = text(content?.secondaryCtaLabel);
  const secondaryUrl = safeExternalUrl(content?.secondaryCtaUrl);

  const noticeTitle = text(content?.dashboardNoticeTitle);
  const noticeBody = text(content?.dashboardNoticeBody);
  const hasActions = Boolean((primaryLabel && primaryUrl) || (secondaryLabel && secondaryUrl));
  const hasNotice = Boolean(noticeTitle || noticeBody);

  return (
    <>
      <SparkPageHeader eyebrow={eyebrow} title={title} subtitle={subtitle} />

      {(description || hasActions || hasNotice) && (
        <div
          className="spark-card"
          data-testid="dashboard-cms-content"
          style={{ display: 'grid', gap: 14 }}
        >
          {description && (
            <p style={{ color: 'var(--c-text-muted)', fontSize: '0.9rem', lineHeight: 1.55 }}>
              {description}
            </p>
          )}

          {hasActions && (
            <div className="spark-cta-row">
              {primaryLabel && primaryUrl && (
                <a
                  className="spark-btn spark-btn-primary spark-btn-sm"
                  href={primaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {primaryLabel}
                  <ExternalLink size={14} />
                </a>
              )}
              {secondaryLabel && secondaryUrl && (
                <a
                  className="spark-btn spark-btn-ghost spark-btn-sm"
                  href={secondaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {secondaryLabel}
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          )}

          {hasNotice && (
            <div className="spark-announcement" style={{ borderLeft: '3px solid var(--c-warning)' }}>
              {noticeTitle && (
                <>
                  <span className="ann-type" style={{ color: 'var(--c-warning)' }}>Thông báo</span>
                  <h4>{noticeTitle}</h4>
                </>
              )}
              {noticeBody && <p>{noticeBody}</p>}
            </div>
          )}
        </div>
      )}
    </>
  );
}
