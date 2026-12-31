'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Flag, Info } from 'lucide-react';
import { Sheet } from './SettingsSheet';
import type { WordOp } from '@/lib/scoring';

const CHIP_BASE = 'mr-1 inline-block rounded px-1 py-0.5';
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

// op  0 -> matched                 (green chip)
// op  1 -> extra word the user said (red chip, struck through)
// op -1 -> word the user missed     (grey chip)
// The example shown in the i explanation: "Man's main end is to glorify" for
// "Man's chief end is to glorify God".
const EXAMPLE: Array<{ op: WordOp; word: string }> = [
  { op: 0, word: "Man's" },
  { op: 1, word: 'main' },
  { op: -1, word: 'chief' },
  { op: 0, word: 'end' },
  { op: 0, word: 'is' },
  { op: 0, word: 'to' },
  { op: 0, word: 'glorify' },
  { op: -1, word: 'God' },
];

export function WordChips({
  diffs,
  className = 'mb-3 rounded-xl bg-card p-5 text-base leading-[1.8]',
  info = true,
  flag,
  onInfo,
}: {
  diffs: Array<{ op: WordOp; word: string }>;
  className?: string;
  /** Show the i that explains the chips. */
  info?: boolean;
  /** A flag beside the i, to report the grade as wrong (lib/gradeReport.ts). */
  flag?: { on: boolean; onToggle: () => void };
  /** The i was tapped: a result pauses here, so it doesn't move on while the explanation is read. */
  onInfo?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      {diffs.map((d, i) => {
        if (d.op === 0) {
          return (
            <span key={i} className={`${CHIP_BASE} bg-diff-ok-bg text-diff-ok`}>
              {d.word}
            </span>
          );
        }
        if (d.op === 1) {
          return (
            <span key={i} className={`${CHIP_BASE} bg-diff-bad-bg text-diff-bad line-through`}>
              {d.word}
            </span>
          );
        }
        return (
          <span key={i} className={`${CHIP_BASE} bg-diff-miss-bg font-bold italic text-diff-miss`}>
            {d.word}
          </span>
        );
      })}
      {/* Kept together, so the flag never wraps away from the i. */}
      <span className="whitespace-nowrap">
        {info && (
          <button
            onClick={(e) => {
              e.stopPropagation(); // on a result, a tap elsewhere pauses and resumes
              onInfo?.();
              setOpen(true);
            }}
            aria-label="About your graded answer"
            className="press-icon inline-flex h-7 w-7 cursor-pointer items-center justify-center border-0 bg-transparent p-0 align-middle text-accent"
          >
            <Info size={16} aria-hidden />
          </button>
        )}
        {flag && (
          <button
            type="button"
            data-tip="flag"
            onClick={(e) => {
              e.stopPropagation(); // on a result, a tap elsewhere pauses the countdown
              flag.onToggle();
            }}
            aria-pressed={flag.on}
            aria-label={flag.on ? 'Flagged to report. Remove the flag' : 'Grade wrong? Flag it to report'}
            title={flag.on ? 'Flagged to report' : 'Grade wrong?'}
            className="press-icon inline-flex h-7 min-w-7 cursor-pointer items-center justify-center gap-1 border-0 bg-transparent p-0 align-middle text-[12px] font-medium text-accent"
          >
            <Flag size={16} fill={flag.on ? 'currentColor' : 'none'} aria-hidden />
            {flag.on && <span aria-hidden>Flagged</span>}
          </button>
        )}
      </span>
      {info &&
        typeof document !== 'undefined' &&
        // Placed against the screen, like the Settings page's sheets, since the chips may sit in a scrolled list.
        createPortal(
          // React passes a portal's events up to the chips' parents, where a tap pauses a result and a drag or scroll
          // moves the review page: stop them here.
          <div
            onClick={stop}
            onPointerDown={stop}
            onWheel={stop}
            onTouchStart={stop}
            onTouchEnd={stop}
            className={`fixed inset-0 z-50 mx-auto max-w-[420px] lg:max-w-none ${open ? '' : 'pointer-events-none'}`}>
            <Sheet open={open} onClose={() => setOpen(false)} title="Graded answer">
              <p className="mt-2 text-[15px] leading-relaxed text-[#444]">
                In your graded answer, each word will be a coloured chip. Green is correct, red is incorrect, and grey is missing.
              </p>
              <WordChips diffs={EXAMPLE} info={false} className="mt-3 rounded-xl bg-card p-4 text-[15px] leading-[1.8]" />
              {flag && (
                <p className="mt-3 text-[15px] leading-relaxed text-[#444]">
                  Think the grade is wrong? Tap the flag then send it to us from the review page at the end of the session.
                </p>
              )}
            </Sheet>
          </div>,
          document.body,
        )}
    </div>
  );
}
