import { forwardRef } from 'react';

/**
 * The inside of the cathedral, behind the window's page: a darker cream wall (design/window/spin-wall.html).
 * The stones round the window are drawn with it (components/StoneSurround.tsx). It covers the whole screen
 * and never moves; it fades in and out as the screen turns (lib/windowTurn.ts).
 */

export const InsideWall = forwardRef<HTMLDivElement, { inside: boolean }>(function InsideWall({ inside }, ref) {
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 bg-[hsl(36_20%_83%)]"
      style={{ opacity: inside ? 1 : 0 }}
    />
  );
});
