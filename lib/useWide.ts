import { useSyncExternalStore } from 'react';

// The same width as Tailwind's `lg:`, where pages switch to their wide-screen layouts.
const QUERY = '(min-width: 1024px)';

const subscribe = (change: () => void) => {
  const m = matchMedia(QUERY);
  m.addEventListener('change', change);
  return () => m.removeEventListener('change', change);
};

/** True on a wide screen, for layouts that also behave differently there (not just look different). */
export const useWide = () => useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches, () => false);
