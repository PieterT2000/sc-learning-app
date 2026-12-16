'use client';

import { useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { getMarkCounts, getTotalQuestions, type ProgressState } from '@/lib/progressStore';
import { RoseWindow } from './RoseWindow';
import { Sheet } from './SettingsSheet';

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
  const [busy, setBusy] = useState(false);
  const counts = getMarkCounts(progress);
  const line = `${counts.none + counts.bronze + counts.silver + counts.gold} of ${getTotalQuestions()} · ${counts.gold} gold`;

  const run = (how: 'share' | 'save') => async () => {
    setBusy(true);
    try {
      const svg = cardRef.current!.querySelector('svg')!;
      const file = new File([await cardImage(svg, line)], 'catechesis-window.png', { type: 'image/png' });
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
    // Placed against the screen, not the page, which may be scrolled.
    <div className={`fixed inset-0 z-30 mx-auto max-w-[420px] ${open ? '' : 'pointer-events-none'}`}>
      <Sheet open={open} onClose={onClose} title="Share your window">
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
      </Sheet>
    </div>
  );
}
