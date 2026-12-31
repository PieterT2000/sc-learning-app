'use client';

import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Minimize2, Pause, Play, Share, Trophy } from 'lucide-react';
import type { ProgressState } from '@/lib/progressStore';
import { useBackLayer } from '@/lib/useBackLayer';
import { endDrag, moveDrag, startDrag } from '@/lib/windowGlass';
import { RoseWindow } from './RoseWindow';

/**
 * The window full screen, to look at it closely. Pinch (or the mouse wheel) zooms in. Tapping or dragging across
 * the window picks questions as on its page (WindowScreens.tsx handles that). Once zoomed in, dragging anywhere moves
 * it about; not zoomed in, it stays put and dragging off it moves the sky behind it, as on Home. The exit button, Escape or the phone's back gesture closes it. The window
 * grows out of its place on the page as the view opens, and shrinks back into it as it closes.
 */

const MAX_ZOOM = 5;

/** The phone's status bar colour (the theme-color tag from app/layout.tsx). */
const barColour = (c?: string) => {
  const tag = document.querySelector('meta[name="theme-color"]');
  const was = tag?.getAttribute('content') ?? undefined;
  if (c) tag?.setAttribute('content', c);
  return was;
};

export function WindowFullScreen({
  progress,
  selected,
  rotation,
  playing,
  hist,
  best,
  onBest,
  from,
  onPlay,
  onShare,
  onClose,
}: {
  progress: ProgressState;
  selected: ReadonlySet<number>;
  rotation: number;
  playing: boolean;
  /** The line under the window while history plays or the best window shows. */
  hist: string;
  /** Showing the best window. */
  best: boolean;
  /** Swaps between today's window and the best; missing while there is no best yet. */
  onBest?: () => void;
  /** The window on the page, which this one grows out of and shrinks back into. */
  from: RefObject<HTMLElement | null>;
  onPlay: () => void;
  onShare: () => void;
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const winRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  // Zoom and pan, applied straight to the element so a pinch doesn't redraw the page.
  const view = useRef({ s: 1, x: 0, y: 0 });
  // How sharp the glass is drawn: caught up with the zoom once a pinch or scroll ends, not on every step.
  const [detail, setDetail] = useState(1);
  // Black status bar while open, to match; back to the page's colour as it starts to close.
  const pageBar = useRef<string>(undefined);
  useEffect(() => {
    pageBar.current = barColour('#000000');
    return () => void barColour(pageBar.current);
  }, []);

  // Moves the window from where it sits full screen (not zoomed) onto the window on the page, and fades in or out
  // what is around it. Reversed, it brings it back.
  const morph = useCallback(
    (out: boolean) => {
      const page = from.current?.getBoundingClientRect();
      const zoom = zoomRef.current!;
      const c = zoom.parentElement!.getBoundingClientRect();
      const ease = 'cubic-bezier(.45,0,.2,1)';
      const opts = { duration: out ? 380 : 480, easing: ease, fill: 'both', direction: out ? 'normal' : 'reverse' } as const;
      if (out) {
        // Zoomed in: zoom back out on the way.
        zoom.animate([{ transform: zoom.style.transform || 'none' }, { transform: 'none' }], { ...opts, direction: 'normal' });
        view.current = { s: 1, x: 0, y: 0 };
        zoom.style.transform = '';
      }
      const fades = [...rootRef.current!.querySelectorAll('[data-fade]')].map((el) =>
        el.animate([{ opacity: 1 }, { opacity: 0 }], opts)
      );
      const win = page
        ? winRef.current!.animate(
            [
              { transform: 'none' },
              {
                transform: `translate(${page.left + page.width / 2 - c.left - c.width / 2}px, ${
                  page.top + page.height / 2 - c.top - c.height / 2
                }px) scale(${page.width / zoom.offsetWidth})`,
              },
            ],
            opts
          )
        : null;
      return [win, ...fades].filter((a): a is Animation => !!a);
    },
    [from]
  );
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opening = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    if (reduced()) return;
    const made = (opening.current = morph(false));
    return () => made.forEach((a) => a.cancel());
  }, [morph]);
  const closing = useRef(false);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    barColour(pageBar.current);
    if (reduced()) return onClose();
    // Nothing more to pick or press as it goes, here or on the page under it (its Share button, say).
    const block = (e: Event) => {
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    for (const t of ['pointerdown', 'click', 'wheel']) rootRef.current!.addEventListener(t, block, true);
    // Closed while still opening: turn the opening round from where it has got to.
    const still = opening.current.filter((a) => a.playState === 'running');
    if (still.length) {
      view.current = { s: 1, x: 0, y: 0 }; // zoomed while opening: back to the size the opening started from
      zoomRef.current!.style.transform = '';
    }
    still.forEach((a) => a.reverse());
    Promise.all((still.length ? still : morph(true)).map((a) => a.finished)).then(onClose, onClose);
  }, [morph, onClose]);
  useBackLayer(true, close); // Escape too

  // Pinch to zoom about the fingers; once zoomed in, drag off the window, or anywhere, to move it. Not zoomed in,
  // dragging off the window moves the sky.
  useEffect(() => {
    const zoom = zoomRef.current!;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; m: { x: number; y: number }; s: number; x: number; y: number } | null = null;
    // This finger drags rather than picks questions: it moves the window once zoomed in, else the sky. Or it pressed
    // the window zoomed in, so it picks on a tap but moves the window once it drags.
    let panning = false;
    let zoomedPress: { x: number; y: number } | null = null;
    // Where the finger went down, and whether it has since dragged or pinched rather than tapped.
    let start = { x: 0, y: 0 };
    let moved = false;
    // Stops the window page picking questions with a finger that turned out to be moving or zooming the window.
    const stopPicking = () => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: -1 }));
    let settle: ReturnType<typeof setTimeout>;
    const sharpen = () => {
      clearTimeout(settle);
      settle = setTimeout(() => setDetail(Math.ceil(view.current.s * 2) / 2), 150);
    };
    const centre = () => {
      const r = zoom.parentElement!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const apply = () => {
      const v = view.current;
      // Not zoomed in, the window stays centred.
      if (v.s <= 1.01) Object.assign(v, { s: 1, x: 0, y: 0 });
      const lim = (zoom.offsetWidth * v.s) / 2;
      v.x = Math.max(-lim, Math.min(lim, v.x));
      v.y = Math.max(-lim, Math.min(lim, v.y));
      zoom.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.s})`;
    };
    // Zooms to `s`, keeping what was under `m0` (when the view was `from`) under `m`.
    const zoomTo = (s: number, m0: { x: number; y: number }, m: { x: number; y: number }, from: { s: number; x: number; y: number }) => {
      const c = centre();
      const v = view.current;
      v.s = Math.max(1, Math.min(MAX_ZOOM, s));
      v.x = m.x - c.x - ((m0.x - c.x - from.x) * v.s) / from.s;
      v.y = m.y - c.y - ((m0.y - c.y - from.y) * v.s) / from.s;
      apply();
    };
    const two = () => {
      const [a, b] = [...pts.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };
    const root = zoom.closest<HTMLElement>('[data-full]')!;
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest('button')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        moved = true;
        stopPicking();
        endDrag();
        pinch = { ...two(), ...view.current };
      } else if (pts.size === 1) {
        start = { x: e.clientX, y: e.clientY };
        moved = false;
        const onGlass = !!(e.target as Element).closest('[data-q], [data-set]');
        panning = !onGlass;
        zoomedPress = onGlass && view.current.s > 1 ? { x: e.clientX, y: e.clientY } : null;
        if (panning && view.current.s === 1) startDrag(e.clientX, e.clientY);
      }
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      if (e.pointerType === 'mouse' && !e.buttons) return up(e); // let go outside the page
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) moved = true;
      if (pinch && pts.size === 2) {
        const { d, m } = two();
        zoomTo((pinch.s * d) / pinch.d, pinch.m, m, pinch);
        return;
      }
      if (pts.size !== 1) return;
      if (zoomedPress && Math.hypot(e.clientX - zoomedPress.x, e.clientY - zoomedPress.y) > 4) {
        zoomedPress = null;
        panning = true;
        stopPicking();
      }
      if (!panning) return;
      if (view.current.s === 1) return void moveDrag(e.clientX, e.clientY);
      view.current.x += dx;
      view.current.y += dy;
      apply();
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!pts.size) {
        endDrag();
        sharpen();
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      endDrag(); // zooming: the sky stops following

      const m = { x: e.clientX, y: e.clientY };
      zoomTo(view.current.s * Math.exp(-e.deltaY / 300), m, m, { ...view.current });
      sharpen();
    };
    // A tap off the glass clears what is picked, as on the page; a drag or pinch that ends there goes no further, so it doesn't.
    const click = (e: MouseEvent) => {
      if (moved && !(e.target as Element).closest('button')) e.stopPropagation();
    };
    root.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    root.addEventListener('wheel', wheel, { passive: false });
    root.addEventListener('click', click);
    return () => {
      clearTimeout(settle);
      endDrag(); // closed mid-drag (Escape, back): don't leave the sky tilted
      root.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      root.removeEventListener('wheel', wheel);
      root.removeEventListener('click', click);
    };
  }, []);

  const icon = 'press-icon cursor-pointer border-0 bg-transparent p-2 text-white opacity-75';
  return (
    <div
      ref={rootRef}
      data-full
      role="dialog"
      aria-modal
      aria-label="Your window, full screen"
      // Under Start (z-20), so what is picked here can be started.
      className="fixed inset-0 z-[15] flex touch-none select-none flex-col overflow-hidden"
    >
      <div data-fade className="absolute inset-0 -z-10 bg-black" />
      <div data-fade className="relative z-20 mx-auto flex h-14 w-full max-w-[420px] shrink-0 items-center justify-end px-4 lg:max-w-none lg:px-6">
        <button onClick={onPlay} aria-label={playing ? 'Stop' : 'Play your history'} className={icon}>
          {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
        </button>
        <button
          onClick={onBest}
          disabled={!onBest}
          aria-label="Your best window"
          aria-pressed={best}
          className={`${icon} rounded-full disabled:cursor-default disabled:opacity-25 ${best ? 'bg-white/20 opacity-100' : ''}`}
        >
          <Trophy size={21} />
        </button>
        <button onClick={onShare} aria-label="Share your window" className={icon}>
          <Share size={21} />
        </button>
        <button onClick={close} aria-label="Close full screen" className={`${icon} -mr-2`}>
          <Minimize2 size={21} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div ref={zoomRef} style={{ transformOrigin: 'center' }}>
          <div ref={winRef}>
            <RoseWindow
              progress={progress}
              size="min(100vw - 1.5rem, 100dvh - 9rem)"
              selected={selected}
              rotation={rotation}
              detail={detail}
            />
          </div>
        </div>
      </div>
      <p data-fade className="box-content h-10 shrink-0 pb-[env(safe-area-inset-bottom)] text-center text-[13px] text-white/60">{hist}</p>
    </div>
  );
}
