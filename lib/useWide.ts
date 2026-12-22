import { useSyncExternalStore } from 'react';

// The same width as Tailwind's `lg:`, where pages switch to their wide-screen layouts.
const QUERY = '(min-width: 1024px)';

/** Whether a CSS media query matches, following the screen as it changes. False on the server. */
export const useMedia = (query: string) =>
  useSyncExternalStore(
    (change) => {
      const m = matchMedia(query);
      m.addEventListener('change', change);
      return () => m.removeEventListener('change', change);
    },
    () => matchMedia(query).matches,
    () => false
  );

/** True on a wide screen, for layouts that also behave differently there (not just look different). */
export const useWide = () => useMedia(QUERY);
