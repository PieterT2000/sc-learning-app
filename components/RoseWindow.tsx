'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { questionMark, type ProgressState } from '@/lib/progressStore';
import { CATEGORIES, covers, createGlass, currentTilt, dragging, listenForTilt, RADII, SECTIONS, TOTAL, type Glass } from '@/lib/windowGlass';

/**
 * The user's progress as a round stained-glass window, drawn live by lib/windowGlass.ts.
 * Over the glass sits an invisible copy of its panes, petals (the inner half for the category, each outer piece
 * for a section) and centre, for tapping and
 * picking (data-q, data-set) and for the outline round what is picked.
 *
 * The window tilts with the phone, or with a finger dragged anywhere on Home, and its light moves with it.
 */

const STEP = (2 * Math.PI) / TOTAL;
const R = { centre: RADII.centre * 100, petalsMid: RADII.petalsMid * 100, petalsOut: RADII.petalsOut * 100, panesIn: RADII.panesIn * 100, panesOut: RADII.panesOut * 100 };
const pt = (r: number, a: number) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
function sector(r0: number, r1: number, a0: number, a1: number) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(r1, a0)}A${r1} ${r1} 0 ${large} 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0} ${r0} 0 ${large} 0 ${pt(r0, a0)}Z`;
}
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const MAX_TILT_DEG = 9;
const WOBBLE_MS = 1300;
/** When the window starts building itself after it appears, and how long the build takes. */
export const BUILD_DELAY_MS = 800;
export const BUILD_MS = 1800;

export function RoseWindow({
  progress,
  size,
  onOpen,
  selected,
  rotation = 0,
  intro = false,
}: {
  progress: ProgressState;
  /** Pixels, or any CSS length. */
  size: number | string;
  /** Called when the window is tapped. Without it the window is for picking questions. */
  onOpen?: () => void;
  /** Questions to pick out; the rest of the glass fades back while any are picked. A petal piece, or the centre, all of whose questions are picked is picked out too. */
  selected?: ReadonlySet<number>;
  /** Degrees, animated. */
  rotation?: number;
  /** Build the window piece by piece as it appears, then wobble it to show it can be tilted. */
  intro?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const glass = useRef<Glass | null>(null);
  const [noGlass, setNoGlass] = useState(false);

  // The shadow under the window comes in with its frame. Set before the first paint, so no shadow shows early.
  useLayoutEffect(() => {
    if (!intro || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = shadowRef.current?.animate([{ boxShadow: '0 0 0 rgba(20,20,25,0)' }, {}], { duration: 600, delay: BUILD_DELAY_MS, fill: 'backwards' });
    return () => a?.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Make the glass and draw it about 30 times a second.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const g = createGlass(canvas);
    if (!g) return setNoGlass(true);
    glass.current = g;
    listenForTilt();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = 0;
    const cur = [0, 0];
    // On the first Home after the app opens: build the window, then wobble it to show it can be tilted.
    const building = intro && !still; // read once, as the window appears
    const start = performance.now() + BUILD_DELAY_MS;
    let wobbling = building;
    const buildAt = (now: number) => (building ? Math.max(0, Math.min(1, (now - start) / BUILD_MS)) : 1);
    const paint = (now: number) => {
      if (tiltRef.current)
        tiltRef.current.style.transform = `perspective(700px) rotateY(${(cur[0] * MAX_TILT_DEG).toFixed(2)}deg) rotateX(${(-cur[1] * MAX_TILT_DEG).toFixed(2)}deg)`;
      g.draw(still ? 0 : now / 1000, [cur[0], cur[1]], buildAt(now));
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const busy = buildAt(now) < 1 || wobbling;
      if (!busy && now - last < 33) return; // every frame while it builds and wobbles, else about 30 a second
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let [tx, ty] = still ? [0, 0] : currentTilt(); // the drag on Home, or the phone
      if (wobbling) {
        // two swings that die away; a finger on the screen takes over at once
        const u = (now - start - BUILD_MS) / WOBBLE_MS;
        if (dragging() || u >= 1) wobbling = false;
        else if (u > 0) {
          const amp = 0.55 * (1 - u) * (1 - u);
          tx += amp * Math.sin(u * Math.PI * 4);
          ty += amp * 0.5 * Math.sin(u * Math.PI * 4 + 1.2);
        }
      }
      // ease towards it, at the same pace whatever the frame rate
      const k = 1 - Math.pow(0.8, dt * 30);
      cur[0] += (tx - cur[0]) * k;
      cur[1] += (ty - cur[1]) * k;
      paint(now);
    };
    // Keep the canvas sharp at its size, and redraw at once so it is never blank between frames.
    const fit = () => {
      const px = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (px && canvas.width !== px) {
        canvas.width = canvas.height = px;
        paint(performance.now());
      }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    fit();
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      glass.current = null;
    };
  }, []);

  useEffect(() => {
    glass.current?.set(progress, selected);
  }, [progress, selected, noGlass]);

  const learned = range(1, TOTAL).filter((id) => questionMark(progress, id) !== 'new').length;
  const label = `Your window: ${learned} of ${TOTAL} questions learned`;
  // A picked pane, petal or the centre gets a dark outline; the glass itself fades the rest back.
  const outline = (on: boolean) => (on ? { stroke: '#111', strokeWidth: 1.4 } : { stroke: 'none' });
  // Clear, but filled, so it can be tapped and can flash when Home lights up new panes.
  const hit = { fill: '#fff', fillOpacity: 0 };

  // Always the same element, so the window can move between Home and its page without being redrawn.
  return (
    <div
      role={onOpen ? 'button' : 'img'}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={label}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (onOpen && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`relative z-10 rounded-full ${onOpen ? 'press-glow cursor-pointer' : 'touch-none'}`}
      style={{ width: size, height: size }}
    >
      <div ref={tiltRef} className="absolute inset-0">
        <div
          ref={shadowRef}
          className={`absolute inset-0 overflow-hidden rounded-full ${noGlass ? 'bg-[#dfe5ea]' : ''}`}
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: 'transform .7s cubic-bezier(.45,0,.2,1)',
            boxShadow: '0 8px 12px rgba(20,20,25,.25), 0 2px 3px rgba(20,20,25,.25)',
          }}
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />
          <svg viewBox="-100 -100 200 200" className="absolute inset-0 h-full w-full" aria-hidden>
            {CATEGORIES.map((c) => (
              <path
                key={c.id}
                data-set={c.id}
                d={sector(R.centre, R.petalsMid, (c.from - 1) * STEP, c.to * STEP)}
                {...hit}
                {...outline(covers(selected, c))}
              />
            ))}
            {SECTIONS.map((s) => (
              <path
                key={s.id}
                data-set={s.id}
                d={sector(R.petalsMid, R.petalsOut, (s.from - 1) * STEP, s.to * STEP)}
                {...hit}
                {...outline(covers(selected, s))}
              />
            ))}
            {range(1, TOTAL).map((id) => (
              <path
                key={id}
                data-q={id}
                d={sector(R.panesIn, R.panesOut, (id - 1) * STEP, id * STEP)}
                {...hit}
                {...outline(!!selected?.has(id))}
              />
            ))}
            <circle r={R.centre} data-set="all" {...hit} {...outline(covers(selected, { from: 1, to: TOTAL }))} />
          </svg>
        </div>
      </div>
    </div>
  );
}
