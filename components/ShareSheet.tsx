'use client';

import { useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { getMarkCounts, getTotalQuestions, type ProgressState } from '@/lib/progressStore';
import { windowImage } from '@/lib/windowGlass';
import { saveFile } from '@/lib/saveFile';
import { RoseWindow } from './RoseWindow';
import { useMyProfile } from './Username';
import { Sheet } from './SettingsSheet';

/**
 * "Share your window" (design/window/page-final.html): a card with the window,
 * the app's name and how far you've got, shared or saved as a picture.
 * Settings will open the same sheet.
 */

const W = 1080;
const H = 1350;

/** Draws the card as a PNG: page colour, the window, the name, a username if asked for, and the line under it. */
async function cardImage(progress: ProgressState, line: string, username: string | null): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8f7f4';
  g.fillRect(0, 0, W, H);
  // The window is drawn afresh at full size, so the picture stays sharp.
  const win = await windowImage(progress, 900);
  if (win) {
    g.shadowColor = 'rgba(20,20,25,.3)';
    g.shadowBlur = 30;
    g.shadowOffsetY = 18;
    g.drawImage(win, 90, 120, 900, 900);
    g.shadowColor = 'transparent';
  }
  const font = getComputedStyle(document.body).fontFamily;
  g.textAlign = 'center';
  g.fillStyle = '#2a2a2a';
  g.font = `500 84px ${font}`;
  g.fillText('Catechesis', W / 2, 1160);
  if (username) {
    g.font = `48px ${font}`;
    g.fillText(username, W / 2, 1230);
  }
  g.fillStyle = '#888888';
  g.font = `40px ${font}`;
  g.fillText(line, W / 2, username ? 1292 : 1230);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('No image'))), 'image/png'));
}

export function ShareSheet({
  open,
  progress,
  dark,
  onClose,
}: {
  open: boolean;
  progress: ProgressState;
  /** Opened over the full-screen window. */
  dark?: boolean;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const username = useMyProfile()?.username ?? null;
  const [named, setNamed] = useState(false);
  const shownName = named ? username : null;
  const counts = getMarkCounts(progress);
  const line = `${counts.none + counts.bronze + counts.silver + counts.gold} of ${getTotalQuestions()} · ${counts.gold} gold`;

  const run = (how: 'share' | 'save') => async () => {
    setBusy(true);
    try {
      const file = new File([await cardImage(progress, line, shownName)], 'catechesis-window.png', { type: 'image/png' });
      if (how === 'share' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Catechesis', text: `My window: ${line}` });
      } else {
        await saveFile(file);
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
    // Placed against the screen, not the page, which may be scrolled; the full width of it, so the dimming covers it all.
    <div className={`fixed inset-0 z-30 ${open ? '' : 'pointer-events-none'}`}>
      <Sheet open={open} onClose={onClose} title="Share your window" scrim={dark ? 'bg-black/50' : undefined}>
        <div ref={cardRef} className="mt-3 flex flex-col items-center gap-2.5 rounded-[18px] border border-line bg-white pb-4 pt-[18px]">
          {open && <RoseWindow progress={progress} size="min(60vw, 260px)" />}
          <div className="text-xl font-medium text-ink">Catechesis</div>
          {shownName && <div className="-mt-1.5 text-[15px] text-ink">{shownName}</div>}
          <small className="text-xs text-muted">{line}</small>
        </div>
        {username && (
          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2.5 text-[15px] text-ink">
            <input type="checkbox" checked={named} onChange={(e) => setNamed(e.target.checked)} className="h-5 w-5 accent-accent" />
            Add my username
          </label>
        )}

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
