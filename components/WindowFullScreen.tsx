'use client';

import { useEffect, useRef, useState } from 'react';
import { Minimize2, Pause, Play, Share } from 'lucide-react';
import type { ProgressState } from '@/lib/progressStore';
import { useBackLayer } from '@/lib/useBackLayer';
import { RoseWindow } from './RoseWindow';

/**
 * The window full screen, to look at it closely. Pinch (or the mouse wheel) zooms in. Tapping or dragging across
 * the window picks questions as on its page (WindowScreens.tsx handles that); dragging off the window, or anywhere
 * once zoomed in, moves it about. Tapping off the window, the exit button, Escape or the phone's back gesture closes it.
 */

const MAX_ZOOM = 5;

export function WindowFullScreen({
  progress,
  selected,
  rotation,
  playing,
  hist,
  onPlay,
  onShare,
  onClose,
}: {
  progress: ProgressState;
  selected: ReadonlySet<number>;
  rotation: number;
  playing: boolean;
  /** The line under the window while history plays. */
  hist: string;
  onPlay: () => void;
  onShare: () => void;
  onClose: () => void;
}) {
  const winRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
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

  // Pinch to zoom about the fingers; drag off the window, or anywhere once zoomed, to move it.
  useEffect(() => {
    const zoom = zoomRef.current!;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; m: { x: number; y: number }; s: number; x: number; y: number } | null = null;
    let moved = false;
    // This finger moves the window rather than picking questions; or it pressed the window zoomed in, so it picks
    // on a tap but moves the window once it drags.
    let panning = false;
    let zoomedPress: { x: number; y: number } | null = null;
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
      if (v.s <= 1.01) v.s = 1;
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
      if (pts.size === 2) {
        moved = true;
        stopPicking();
        pinch = { ...two(), ...view.current };
      } else if (pts.size === 1) {
        const onGlass = !!(e.target as Element).closest('[data-q], [data-set]');
        panning = !onGlass;
        zoomedPress = onGlass && view.current.s > 1 ? { x: e.clientX, y: e.clientY } : null;
      }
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
        return;
      }
      if (pts.size !== 1) return;
      if (zoomedPress && Math.hypot(e.clientX - zoomedPress.x, e.clientY - zoomedPress.y) > 4) {
        zoomedPress = null;
        panning = true;
        stopPicking();
      }
      if (!panning) return;
      if (Math.abs(dx) + Math.abs(dy) > 1) moved = true;
      view.current.x += dx;
      view.current.y += dy;
      apply();
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!pts.size) sharpen();
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const m = { x: e.clientX, y: e.clientY };
      zoomTo(view.current.s * Math.exp(-e.deltaY / 300), m, m, { ...view.current });
      sharpen();
    };
    // A tap off the window (not the end of a drag or pinch) closes the view, and goes no further, so it doesn't
    // clear what is picked.
    const click = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest('button') || winRef.current?.contains(t)) return;
      e.stopPropagation();
      if (!moved) onClose();
    };
    root.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    root.addEventListener('wheel', wheel, { passive: false });
    root.addEventListener('click', click);
    return () => {
      clearTimeout(settle);
      root.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      root.removeEventListener('wheel', wheel);
      root.removeEventListener('click', click);
    };
  }, [onClose]);

  const icon = 'press-icon cursor-pointer border-0 bg-transparent p-2 text-ink opacity-75';
  return (
    <div
      data-full
      role="dialog"
      aria-modal
      aria-label="Your window, full screen"
      // Under Start (z-20), so what is picked here can be started.
      className="fixed inset-0 z-[15] flex touch-none select-none flex-col overflow-hidden bg-page animate-[rise_.25s_both]"
    >
      <div className="relative z-20 mx-auto flex h-14 w-full max-w-[420px] shrink-0 items-center justify-end px-4">
        <button onClick={onPlay} aria-label={playing ? 'Stop' : 'Play your history'} className={icon}>
          {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
        </button>
        <button onClick={onShare} aria-label="Share your window" className={icon}>
          <Share size={21} />
        </button>
        <button onClick={onClose} aria-label="Close full screen" className={`${icon} -mr-2`}>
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
      <p className="h-10 shrink-0 text-center text-[13px] text-muted">{hist}</p>
    </div>
  );
}
