'use client';

import { useEffect } from 'react';
import { OFFLINE_LINES, recordedPath } from '@/lib/recordedSpeech';

/** Fetched only when needed, so a page may not have loaded them by the time it is saved. */
const ART = ['/window/coin-bronze.svg', '/window/coin-silver.png', '/window/coin-gold.svg'];

/**
 * Registers /sw.js (public/sw.js) once the page has loaded, so it never competes
 * with the first paint, then has it save everything the app needs to open and run
 * with no connection. Production builds only: in `next dev` a worker would
 * serve stale scripts and hide edits.
 */
export default function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator) || location.pathname.startsWith('/admin')) return;
    const register = async () => {
      try {
        await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        const { active } = await navigator.serviceWorker.ready;
        // The files that otherwise load later: every other screen, and the proof texts.
        await Promise.all([import('@/components/screens'), import('@/lib/scripture.json')]);
        // What this page has loaded, including before the worker was there to see it.
        const loaded = performance
          .getEntriesByType('resource')
          .map((e) => new URL(e.name))
          .filter((u) => u.origin === location.origin && u.pathname.startsWith('/_next/static/'))
          .map((u) => u.pathname + u.search);
        active?.postMessage({ type: 'save', page: location.pathname, files: [...new Set([...loaded, ...ART])] });
        // The recorded questions and short lines, about 2.8 MB.
        active?.postMessage({ type: 'save-voice', files: OFFLINE_LINES.map((l) => recordedPath(l.text, l.rate)) });
      } catch {
        // Not installable, or no connection to save from; the app works the same online.
      }
    };
    if (document.readyState === 'complete') void register();
    else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);
  return null;
}
