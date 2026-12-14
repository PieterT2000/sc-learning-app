import { useCallback, useEffect, useRef } from 'react';

// Minimal shape of a Screen Wake Lock sentinel - avoids depending on the
// lib.dom typings, which aren't present in every toolchain.
type WakeLockSentinelLike = {
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
};

/**
 * Keeps the screen on between acquire() and release() so a slow recitation
 * isn't cut off by the display sleeping. The browser drops the lock when the
 * tab is hidden, so it is taken again on return; unmounting releases it.
 */
export function useWakeLock() {
  const lockRef = useRef<WakeLockSentinelLike | null>(null);
  const wantedRef = useRef(false);

  const acquire = useCallback(async () => {
    wantedRef.current = true;
    if (lockRef.current) return;
    try {
      const wl = (
        navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        }
      ).wakeLock;
      if (!wl) return;
      const sentinel = await wl.request('screen');
      if (!wantedRef.current) {
        sentinel.release().catch(() => {}); // released while we were waiting
        return;
      }
      lockRef.current = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (lockRef.current === sentinel) lockRef.current = null;
      });
    } catch {
      // Not fatal - the OS may still dim the screen (battery saver, no
      // permission, not visible).
    }
  }, []);

  const release = useCallback(() => {
    wantedRef.current = false;
    lockRef.current?.release().catch(() => {});
    lockRef.current = null;
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && wantedRef.current) void acquire();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [acquire, release]);

  return { acquire, release };
}
