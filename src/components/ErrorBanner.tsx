import React from 'react';
import { AlertCircle } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  return (
    <div className="error-banner" role="alert">
      <AlertCircle size={16} className="error-icon" />
      <div style={{ flex: 1 }}>
        <p>{message}</p>
        {onRetry && (
          <button
            type="button"
            className="spark-btn spark-btn-ghost spark-btn-sm"
            onClick={onRetry}
            style={{ marginTop: 8 }}
          >
            Thử lại
          </button>
        )}
      </div>
    </div>
  );
}
