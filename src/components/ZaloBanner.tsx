import { useEffect, useState } from 'react';
import { isRunningInZalo, useZaloOptimization } from '../utils/detectZalo';

/**
 * ZaloBanner - Shows when app is opened in Zalo browser
 * Provides enhanced UX and confirms Zalo integration
 */
export function ZaloBanner() {
  const { isInZalo, initZaloStyles } = useZaloOptimization();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Initialize Zalo-specific styles
    initZaloStyles();

    // Show banner for 5 seconds when opened in Zalo
    if (isInZalo) {
      setIsVisible(true);
      const timer = setTimeout(() => setIsVisible(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [isInZalo, initZaloStyles]);

  if (!isInZalo || !isVisible) return null;

  return (
    <div className="zalo-banner">
      <div className="zalo-banner-content">
        <span className="zalo-icon">💬</span>
        <span className="zalo-text">
          Đang chạy trong Zalo - Trải nghiệm tối ưu!
        </span>
        <button 
          className="zalo-close" 
          onClick={() => setIsVisible(false)}
          aria-label="Close banner"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

/**
 * MobileOptimization - Add mobile-specific optimizations
 */
export function MobileOptimization() {
  useEffect(() => {
    // Check if mobile
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent
    );

    if (isMobile && typeof document !== 'undefined') {
      document.body.classList.add('mobile-device');
    }

    // Add running-in-zalo class
    if (isRunningInZalo()) {
      document.body.classList.add('running-in-zalo');
    }
  }, []);

  return null;
}
