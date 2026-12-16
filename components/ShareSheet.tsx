'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { getMarkCounts, getTotalQuestions, type ProgressState } from '@/lib/progressStore';
import { RoseWindow } from './RoseWindow';

/**
 * "Share your window" (design/window/page-final.html): a card with the window,
 * the app's name and how far you've got, shared or saved as a picture.
 * Settings will open the same sheet.
 */

const W = 1080;
const H = 1350;

/** Draws the card as a PNG: page colour, the window, the name and the line under it. */
async function cardImage(svg: SVGSVGElement, line: string): Promise<Blob> {
  // The glass colours come from CSS classes, which don't survive outside the page: copy them in.
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const from = svg.querySelectorAll('*');
  copy.querySelectorAll('*').forEach((el, i) => {
    if (el.getAttribute('class')) el.setAttribute('fill', getComputedStyle(from[i]).fill);
  });
  copy.removeAttribute('style');
  copy.setAttribute('width', '900');
  copy.setAttribute('height', '900');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8f7f4';
  g.fillRect(0, 0, W, H);
  // The grey sky behind the clear glass.
  const sky = g.createLinearGradient(0, 120, 0, 1020);
  sky.addColorStop(0, '#b4b9bf');
  sky.addColorStop(1, '#e1e3e6');
  g.fillStyle = sky;
  g.beginPath();
  g.arc(W / 2, 570, 450, 0, 2 * Math.PI);
  g.fill();
  g.drawImage(img, 90, 120, 900, 900);
  const font = getComputedStyle(document.body).fontFamily;
  g.textAlign = 'center';
  g.fillStyle = '#2a2a2a';
  g.font = `500 84px ${font}`;
  g.fillText('Catechesis', W / 2, 1160);
  g.fillStyle = '#888888';
  g.font = `40px ${font}`;
  g.fillText(line, W / 2, 1230);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('No image'))), 'image/png'));
}

function download(file: File) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function ShareSheet({ open, progress, onClose }: { open: boolean; progress: ProgressState; onClose: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const counts = getMarkCounts(progress);
  const line = `${counts.none + counts.bronze + counts.silver + counts.gold} of ${getTotalQuestions()} · ${counts.gold} gold`;

  // Behaves as a dialog: focus moves in on open, Escape closes, focus goes back on close.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => closeRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [open, onClose]);

  const picture = async () => {
    const svg = cardRef.current!.querySelector('svg')!;
    return new File([await cardImage(svg, line)], 'catechesis-window.png', { type: 'image/png' });
  };

  const run = (how: 'share' | 'save') => async () => {
    setBusy(true);
    try {
      const file = await picture();
      if (how === 'share' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Catechesis', text: `My window: ${line}` });
      } else {
        download(file);
      }
    } catch (e) {
      // Closing the phone's share menu is not an error.
      if ((e as Error).name !== 'AbortError') console.error(e);
    } finally {
      setBusy(false);
    }
  };

  const action =
    'flex cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent p-0 text-xs text-muted disabled:opacity-50';
  const circle = 'flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-line text-ink';

  return (
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-page/40 backdrop-blur-[10px] transition-opacity duration-200 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-modal={open}
        aria-label="Share your window"
        className={`fixed inset-x-2.5 bottom-2.5 z-40 mx-auto max-w-[400px] rounded-[26px] border border-line bg-page px-[22px] pb-6 pt-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.14)] transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(.2,.8,.2,1)] ${
          open ? 'opacity-100' : 'invisible translate-y-6 scale-[.98] opacity-0'
        }`}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-line" />
        <div className="mb-0.5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">Share your window</h2>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close"
            className="-mr-[7px] flex h-11 w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-muted"
          >
            <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-line bg-white">
              <X size={16} strokeWidth={1.75} aria-hidden />
            </span>
          </button>
        </div>

        <div ref={cardRef} className="mt-3 flex flex-col items-center gap-2.5 rounded-[18px] border border-line bg-white pb-4 pt-[18px]">
          {open && <RoseWindow progress={progress} size={200} />}
          <div className="text-xl font-medium text-ink">Catechesis</div>
          <small className="text-xs text-muted">{line}</small>
        </div>

        <div className="mt-4 flex justify-around">
          <button onClick={run('share')} disabled={busy} className={action}>
            <span className={circle}>
              <Share2 size={18} aria-hidden />
            </span>
            Share
          </button>
          <button onClick={run('save')} disabled={busy} className={action}>
            <span className={circle}>
              <Download size={18} aria-hidden />
            </span>
            Save image
          </button>
        </div>
      </div>
    </>
  );
}
