'use client';

import { useEffect, useRef, useState } from 'react';
import { Minimize, Pause, Play, Share } from 'lucide-react';
import type { ProgressState } from '@/lib/progressStore';
import { endDrag, moveDrag, startDrag } from '@/lib/windowGlass';
import { useBackLayer } from '@/lib/useBackLayer';
import { RoseWindow } from './RoseWindow';

/**
 * The window full screen, to look at it closely. Pinch (or the mouse wheel) zooms in, a finger drags it about
 * once zoomed, and before that a drag tilts it as on its page. Tapping off the window, the exit button, Escape
 * or the phone's back gesture closes it.
 *
 * Now and then a bird flies past in front of the window. Sharing while it is in front puts it in the picture.
 */

// The bird, side on and facing right, in a 100 × 60 box: its body, and its wing raised or lowered.
const BIRD_BODY =
  'M24 40C32 33 50 31 66 33C72 29 80 29 85 33L95 35L86 38C82 43 72 45 62 45C48 47 36 46 26 44L5 50L13 41L3 33Z';
const BIRD_WINGS = ['M38 37C41 24 50 10 64 2C62 15 60 26 57 35Z', 'M38 39C43 47 50 54 62 60C62 51 60 44 57 39Z'];
export const BIRD_COLOUR = '#33353b';

/** Where the bird was over the window when share was tapped: its centre and width as parts of the window's width. */
export interface BirdShot {
  x: number;
  y: number;
  w: number;
  /** Flying left. */
  flip: boolean;
  wing: 0 | 1;
}

/** The bird drawn into a picture, centred at (x, y), `w` pixels wide. */
export function drawBird(g: CanvasRenderingContext2D, b: BirdShot, x: number, y: number, w: number) {
  const k = w / 100;
  g.save();
  g.translate(x, y);
  g.scale(b.flip ? -k : k, k);
  g.translate(-50, -30);
  g.fillStyle = BIRD_COLOUR;
  g.fill(new Path2D(BIRD_BODY));
  g.fill(new Path2D(BIRD_WINGS[b.wing]));
  g.restore();
}

/** The bird as an SVG, for the page. */
export function BirdSvg({ wing, flip, className, style }: { wing: 0 | 1; flip?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 100 60" className={className} style={style} aria-hidden>
      <g fill={BIRD_COLOUR} transform={flip ? 'matrix(-1 0 0 1 100 0)' : undefined}>
        <path d={BIRD_BODY} />
        <path d={BIRD_WINGS[wing]} />
      </g>
    </svg>
  );
}

// ponytail: how rarely the bird comes and how fast it crosses; tune to taste.
const FIRST_BIRD_MS = [8000, 25000];
const NEXT_BIRD_MS = [20000, 50000];
const FLIGHT_MS = 1500;
const FLAP_MS = 90;
const MAX_ZOOM = 5;
const between = ([a, b]: number[]) => a + Math.random() * (b - a);

export function WindowFullScreen({
  progress,
  playing,
  hist,
  onPlay,
  onShare,
  onClose,
}: {
  progress: ProgressState;
  playing: boolean;
  /** The line under the window while history plays. */
  hist: string;
  onPlay: () => void;
  /** With the bird, if it was in front of the window. */
  onShare: (bird: BirdShot | null) => void;
  onClose: () => void;
}) {
  const winRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const birdRef = useRef<SVGSVGElement>(null);
  const bird = useRef<{ flip: boolean; wing: 0 | 1 } | null>(null);
  // Zoom and pan, applied straight to the element so a pinch doesn't redraw the page.
  const view = useRef({ s: 1, x: 0, y: 0 });
  // How sharp the glass is drawn: caught up with the zoom once a pinch or scroll ends, not on every step.
  const [detail, setDetail] = useState(1);
  useBackLayer(true, onClose);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The bird: rarely, at a random time, quickly across the screen at the height of the window.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setTimeout>;
    let raf = 0;
    const fly = () => {
      const el = birdRef.current;
      const win = winRef.current;
      if (!el || !win) return;
      const r = win.getBoundingClientRect();
      const size = win.offsetWidth; // not zoomed
      const w = size * 0.2;
      const flip = Math.random() < 0.5;
      const y0 = r.top + r.height * (0.2 + Math.random() * 0.6);
      const rise = (Math.random() - 0.5) * size * 0.4;
      const start = performance.now();
      const b = { flip, wing: 0 as 0 | 1 };
      bird.current = b;
      el.style.width = `${w}px`;
      el.style.display = 'block';
      const step = (now: number) => {
        const t = (now - start) / FLIGHT_MS;
        if (t >= 1) {
          el.style.display = 'none';
          bird.current = null;
          timer = setTimeout(fly, between(NEXT_BIRD_MS));
          return;
        }
        const across = -w + t * (innerWidth + 2 * w);
        const x = flip ? innerWidth - across : across;
        const y = y0 + rise * t + Math.sin(t * Math.PI * 3) * size * 0.015;
        b.wing = Math.floor((now - start) / FLAP_MS) % 2 ? 1 : 0;
        el.style.transform = `translate(${x - w / 2}px, ${y - w * 0.3}px)`;
        el.querySelectorAll('path')[1].setAttribute('d', BIRD_WINGS[b.wing]);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    timer = setTimeout(fly, between(FIRST_BIRD_MS));
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Pinch to zoom about the fingers, drag to pan once zoomed; before that, a drag tilts the window.
  useEffect(() => {
    const zoom = zoomRef.current!;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; m: { x: number; y: number }; s: number; x: number; y: number } | null = null;
    let moved = false;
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
      if (!pts.size) moved = false;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      endDrag();
      if (pts.size === 2) {
        moved = true;
        pinch = { ...two(), ...view.current };
      } else if (pts.size === 1 && view.current.s === 1) startDrag(e.clientX, e.clientY);
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pinch && pts.size === 2) {
        const { d, m } = two();
        zoomTo((pinch.s * d) / pinch.d, pinch.m, m, pinch);
      } else if (pts.size === 1 && view.current.s > 1) {
        if (Math.abs(dx) + Math.abs(dy) > 1) moved = true;
        view.current.x += dx;
        view.current.y += dy;
        apply();
      } else if (pts.size === 1 && moveDrag(e.clientX, e.clientY)) moved = true;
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
      const m = { x: e.clientX, y: e.clientY };
      zoomTo(view.current.s * Math.exp(-e.deltaY / 300), m, m, { ...view.current });
      sharpen();
    };
    // A tap off the window (not the end of a drag or pinch) closes the view.
    const click = (e: MouseEvent) => {
      const t = e.target as Element;
      if (moved || t.closest('button') || winRef.current?.contains(t)) return;
      onClose();
    };
    root.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    root.addEventListener('wheel', wheel, { passive: false });
    root.addEventListener('click', click);
    return () => {
      endDrag();
      clearTimeout(settle);
      root.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      root.removeEventListener('wheel', wheel);
      root.removeEventListener('click', click);
    };
  }, [onClose]);

  // The bird counts if its middle is over the window, as it looks on screen (zoomed or not).
  const share = () => {
    const b = bird.current;
    const el = birdRef.current;
    const win = winRef.current;
    if (!b || !el || !win) return onShare(null);
    const br = el.getBoundingClientRect();
    const wr = win.getBoundingClientRect();
    const x = (br.left + br.width / 2 - wr.left) / wr.width;
    const y = (br.top + br.height / 2 - wr.top) / wr.width;
    const over = Math.hypot(x - 0.5, y - 0.5) < 0.5;
    onShare(over ? { x, y, w: br.width / wr.width, flip: b.flip, wing: b.wing } : null);
  };

  const icon = 'press-icon cursor-pointer border-0 bg-transparent p-2 text-ink opacity-75';
  return (
    <div
      data-full
      role="dialog"
      aria-modal
      aria-label="Your window, full screen"
      className="fixed inset-0 z-[25] flex touch-none select-none flex-col overflow-hidden bg-page animate-[rise_.25s_both]"
    >
      <div className="relative z-20 mx-auto flex h-14 w-full max-w-[420px] shrink-0 items-center justify-end px-4">
        <button onClick={onPlay} aria-label={playing ? 'Stop' : 'Play your history'} className={icon}>
          {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
        </button>
        <button onClick={share} aria-label="Share your window" className={icon}>
          <Share size={21} />
        </button>
        <button onClick={onClose} aria-label="Close full screen" className={`${icon} -mr-2`}>
          <Minimize size={21} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div ref={zoomRef} style={{ transformOrigin: 'center' }}>
          <div ref={winRef}>
            <RoseWindow progress={progress} size="min(100vw - 1.5rem, 100dvh - 9rem)" detail={detail} />
          </div>
        </div>
      </div>
      <p className="h-10 shrink-0 text-center text-[13px] text-muted">{hist}</p>
      <svg
        ref={birdRef}
        viewBox="0 0 100 60"
        className="pointer-events-none fixed left-0 top-0 z-10 hidden"
        style={{ willChange: 'transform' }}
        aria-hidden
      >
        <g fill={BIRD_COLOUR}>
          <path d={BIRD_BODY} />
          <path d={BIRD_WINGS[0]} />
        </g>
      </svg>
    </div>
  );
}
