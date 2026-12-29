'use client';

import { useEffect, useRef, useState } from 'react';
import { questionMark, type ProgressState } from '@/lib/progressStore';
import { catechism } from '@/lib/catechism';
import { isSliding } from '@/lib/pageTransition';
import { octagonPaths } from '@/lib/octagonWindow';
import { categories, covers, currentTilt, listenForTilt, RADII, sections, total, windowPane, type Glass } from '@/lib/windowGlass';

/**
 * The user's progress as a stained-glass window, round for the Shorter Catechism and an octagon for the Larger,
 * drawn live by lib/windowGlass.ts.
 * Over the glass sits an invisible copy of its panes, petals (the inner half for the category, each outer piece
 * for a section) and centre, for tapping and
 * picking (data-q, data-set) and for the outline round what is picked.
 *
 * The window stays still in its wall; tilting the phone, or dragging a finger on the screen, moves the sky
 * behind the glass and the light on it, so it looks 3D.
 */

const R = { centre: RADII.centre * 100, petalsMid: RADII.petalsMid * 100, petalsOut: RADII.petalsOut * 100, panesIn: RADII.panesIn * 100, panesOut: RADII.panesOut * 100 };
const pt = (r: number, a: number) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
function sector(r0: number, r1: number, a0: number, a1: number) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(r1, a0)}A${r1} ${r1} 0 ${large} 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0} ${r0} 0 ${large} 0 ${pt(r0, a0)}Z`;
}
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** The octagon's outline, as a share of the square it is drawn in. */
const OCTAGON_CLIP = '[clip-path:polygon(29.3%_0,70.7%_0,100%_29.3%,100%_70.7%,70.7%_100%,29.3%_100%,0_70.7%,0_29.3%)]';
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
  detail = 1,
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
  /** Build the window piece by piece as it appears. */
  intro?: boolean;
  /** Draw the glass this many times sharper, for a window zoomed in. */
  detail?: number;
}) {
  const holderRef = useRef<HTMLDivElement>(null);
  const glass = useRef<Glass | null>(null);
  const openedOnPress = useRef(false);
  const [noGlass, setNoGlass] = useState(false);
  const detailRef = useRef(detail);
  detailRef.current = detail;
  const fitRef = useRef<() => void>(undefined);

  // Make the glass and draw it about 30 times a second.
  useEffect(() => {
    const pane = windowPane();
    if (!pane) return setNoGlass(true);
    const { canvas, glass: g } = pane;
    canvas.className = 'absolute inset-0 h-full w-full';
    holderRef.current!.append(canvas);
    glass.current = g;
    listenForTilt();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = 0;
    const cur = [0, 0];
    // On the first Home after the app opens: build the window.
    const building = intro && !still; // read once, as the window appears
    // The build's clock starts at the first frame, not here: setting up the glass can hold up the page, and a
    // clock started before that would skip the start of the build.
    let start = -1;
    const buildAt = (now: number) => (!building ? 1 : start < 0 ? 0 : Math.max(0, Math.min(1, (now - start) / BUILD_MS)));
    const paint = (now: number) => {
      g.draw(still ? 0 : now / 1000, [cur[0], cur[1]], buildAt(now));
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (start < 0) start = now + BUILD_DELAY_MS;
      if (isSliding() && last) return; // one frame drawn with its progress, then still
      const busy = buildAt(now) < 1;
      if (!busy && now - last < 33) return; // every frame while it builds, else about 30 a second
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const [tx, ty] = still ? [0, 0] : currentTilt(); // the drag, or the phone
      // ease towards it, at the same pace whatever the frame rate
      const k = 1 - Math.pow(0.8, dt * 30);
      cur[0] += (tx - cur[0]) * k;
      cur[1] += (ty - cur[1]) * k;
      paint(now);
    };
    // Keep the canvas sharp at its size, and redraw at once so it is never blank between frames.
    const fit = () => {
      // ponytail: capped so a zoomed-in window stays quick to draw; raise it if zoom looks soft on big screens.
      const px = Math.round(Math.min(2560, canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1) * detailRef.current));
      if (px && canvas.width !== px) {
        canvas.width = canvas.height = px;
        paint(performance.now());
      }
    };
    fitRef.current = fit;
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    fit();
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.remove();
      glass.current = null;
    };
  }, []);

  useEffect(() => fitRef.current?.(), [detail]);

  useEffect(() => {
    glass.current?.set(progress, selected);
  }, [progress, selected, noGlass]);

  // The Larger Catechism's window is an octagon (lib/octagonWindow.ts); it doesn't turn.
  const octagon = catechism === 'larger';
  const TOTAL = total(), STEP = (2 * Math.PI) / TOTAL, CATEGORIES = categories(), SECTIONS = sections();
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
      // With a mouse it opens as the button goes down, which feels as quick as a tap on a phone.
      onPointerDown={(e) => {
        openedOnPress.current = false;
        if (!onOpen || e.pointerType !== 'mouse' || e.button !== 0) return;
        openedOnPress.current = true;
        onOpen();
      }}
      onClick={(e) => {
        if (openedOnPress.current) {
          // The click that ends that press lands on the window's page: it mustn't pick anything there.
          openedOnPress.current = false;
          e.stopPropagation();
        } else onOpen?.();
      }}
      onKeyDown={(e) => {
        if (onOpen && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`relative z-10 ${octagon ? 'pointer-events-none' : 'rounded-full'} ${onOpen ? 'press-glow cursor-pointer' : 'touch-none'}`}
      style={{ width: size, height: size }}
    >
      <div
        className={`absolute inset-0 ${octagon ? '' : 'overflow-hidden rounded-full'} ${noGlass ? `bg-[#dfe5ea] ${octagon ? OCTAGON_CLIP : ''}` : ''}`}
        style={
          octagon
            ? { filter: 'drop-shadow(0 8px 6px rgba(20,20,25,.25)) drop-shadow(0 2px 1.5px rgba(20,20,25,.25))' }
            : {
                transform: `rotate(${rotation}deg)`,
                transition: 'transform .7s cubic-bezier(.45,0,.2,1)',
                boxShadow: '0 8px 12px rgba(20,20,25,.25), 0 2px 3px rgba(20,20,25,.25)',
              }
        }
      >
        <div ref={holderRef} aria-hidden />
        {/* Only the octagon takes clicks, not the corners of its square. The clip is here, not on the whole window, where it would cut off the shadow. */}
        <svg viewBox="-100 -100 200 200" className={`absolute inset-0 h-full w-full ${octagon ? `pointer-events-auto ${OCTAGON_CLIP}` : ''}`} aria-hidden>
          {octagon && octagonPaths().map((o) =>
            o.q ? (
              <path key={`q${o.q}`} data-q={o.q} d={o.d} {...hit} {...outline(!!selected?.has(o.q))} />
            ) : (
              <path key={o.set!.id} data-set={o.set!.id} d={o.d} {...hit} {...outline(covers(selected, o.set!))} />
            )
          )}
          {!octagon && CATEGORIES.map((c) => (
            <path
              key={c.id}
              data-set={c.id}
              d={sector(R.centre, R.petalsMid, (c.from - 1) * STEP, c.to * STEP)}
              {...hit}
              {...outline(covers(selected, c))}
            />
          ))}
          {!octagon && SECTIONS.map((s) => (
            <path
              key={s.id}
              data-set={s.id}
              d={sector(R.petalsMid, R.petalsOut, (s.from - 1) * STEP, s.to * STEP)}
              {...hit}
              {...outline(covers(selected, s))}
            />
          ))}
          {!octagon && range(1, TOTAL).map((id) => (
            <path
              key={id}
              data-q={id}
              d={sector(R.panesIn, R.panesOut, (id - 1) * STEP, id * STEP)}
              {...hit}
              {...outline(!!selected?.has(id))}
            />
          ))}
          {!octagon && <circle r={R.centre} data-set="all" {...hit} {...outline(covers(selected, { from: 1, to: TOTAL }))} />}
        </svg>
      </div>
    </div>
  );
}
