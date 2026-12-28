'use client';

import { useLayoutEffect, useRef } from 'react';
import { useOffline } from '@/lib/connection';

/** The bar across the top of Home in offline mode. Its height goes in --bar (app/globals.css), which Home starts below. */
export function OfflineBar() {
  const offline = useOffline();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const resized = new ResizeObserver(() => root.style.setProperty('--bar', `${ref.current?.offsetHeight ?? 0}px`));
    root.style.setProperty('--bar', `${ref.current!.offsetHeight}px`);
    resized.observe(ref.current!);
    return () => {
      resized.disconnect();
      root.style.removeProperty('--bar');
    };
  }, [offline]);

  return (
    // Always there, so a screen reader announces the message when it appears.
    <div ref={ref} role="status" className="fixed inset-x-0 top-0 z-[9]">
      {offline && (
        <p className="m-0 bg-accent px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-center text-[13px] leading-snug text-white">
          You are in offline mode. Everything still works, except voice recognition. Either type your answers or use your keyboard&rsquo;s voice typing tool.
        </p>
      )}
    </div>
  );
}
