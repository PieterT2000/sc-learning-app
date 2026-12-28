import { useSyncExternalStore } from 'react';

/**
 * Whether the app is in offline mode. Checked as the app opens (app/page.tsx) and as each session starts
 * (HandsFreeMode.tsx), and left alone in between, so a session never changes how it is answered part-way.
 */
const TRIES = 30;
const WAIT_MS = 100;

let offline = false;
const listeners = new Set<() => void>();

export const isOffline = () => offline;

/** Checks now; true if there is no connection. */
export async function checkOffline(): Promise<boolean> {
  // navigator.onLine is only sure when it says no: wifi with no internet behind it counts as online. So ask the
  // server too. The service worker leaves HEAD requests alone, so a saved copy can't answer. Any answer will do.
  let reached = navigator.onLine ? null : false;
  if (reached === null) {
    const request = fetch('/manifest.webmanifest', { method: 'HEAD', cache: 'no-store' }).then(
      () => (reached = true),
      () => (reached = false)
    );
    // 3 seconds, counted in short waits: one long timer would run out while a slow phone is busy drawing the window,
    // with the answer already in.
    for (let i = 0; i < TRIES && reached === null; i++) await Promise.race([request, new Promise((r) => setTimeout(r, WAIT_MS))]);
  }
  offline = !reached;
  listeners.forEach((l) => l());
  return offline;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useOffline = () => useSyncExternalStore(subscribe, isOffline, () => false);
