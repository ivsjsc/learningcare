/**
 * Detect if app is running in Zalo's built-in browser
 */

export function isRunningInZalo(): boolean {
  if (typeof window === 'undefined') return false;
  
  const userAgent = navigator.userAgent.toLowerCase();
  return userAgent.includes('zalo') || userAgent.includes('zaloapp');
}

/**
 * Get Zalo user info if available (from URL params or cookies)
 */
export function getZaloUserInfo(): { userId?: string; accessToken?: string } {
  if (typeof window === 'undefined') return {};

  const params = new URLSearchParams(window.location.search);
  
  return {
    userId: params.get('zalo_user_id') || undefined,
    accessToken: params.get('access_token') || undefined,
  };
}

/**
 * Log analytics event for Zalo users
 */
export function logZaloEvent(eventName: string, data?: Record<string, any>) {
  if (!isRunningInZalo()) return;

  // Log to console for debugging
  console.log(`[Zalo Analytics] ${eventName}:`, data);

  // TODO: Integrate with Firebase Analytics
  // import { logEvent } from 'firebase/analytics';
  // logEvent(analytics, `zalo_${eventName}`, {
  //   platform: 'zalo',
  //   timestamp: Date.now(),
  //   ...data,
  // });
}

/**
 * Optimize UI for Zalo browser
 */
export function useZaloOptimization() {
  const isInZalo = isRunningInZalo();

  return {
    isInZalo,
    // Add Zalo-specific CSS class to body
    initZaloStyles: () => {
      if (isInZalo && typeof document !== 'undefined') {
        document.body.classList.add('running-in-zalo');
      }
    },
    // Log page view
    logPageView: (pageName: string) => {
      logZaloEvent('page_view', { page_name: pageName });
    },
  };
}
