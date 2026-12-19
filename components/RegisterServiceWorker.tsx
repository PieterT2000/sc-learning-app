'use client';

import { useEffect } from 'react';

/**
 * Registers /sw.js (public/sw.js) once the page has loaded, so it never competes
 * with the first paint. Production builds only: in `next dev` a worker would
 * serve stale scripts and hide edits.
 */
export default function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Not installable or no offline copy; the app works the same online.
      });
    };
    if (document.readyState === 'complete') register();
    else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);
  return null;
}
