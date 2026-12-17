'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { Sheet } from './SettingsSheet';
import type { WordOp } from '@/lib/scoring';

const CHIP_BASE = 'mr-1 inline-block rounded px-1 py-0.5';

// op  0 -> matched                 (green chip)
// op  1 -> extra word the user said (red chip, struck through)
// op -1 -> word the user missed     (faded red chip, bracketed)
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
}: {
  diffs: Array<{ op: WordOp; word: string }>;
  className?: string;
  /** Show the i that explains the chips. */
  info?: boolean;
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
          <span key={i} className={`${CHIP_BASE} bg-diff-bad-bg italic text-diff-bad opacity-60`}>
            [{d.word}]
          </span>
        );
      })}
      {info && (
        <button
          onClick={() => setOpen(true)}
          aria-label="About your graded answer"
          className="press-icon inline-flex h-7 w-7 cursor-pointer items-center justify-center border-0 bg-transparent p-0 align-middle text-accent"
        >
          <Info size={16} aria-hidden />
        </button>
      )}
      {info &&
        typeof document !== 'undefined' &&
        // Placed against the screen, like the Settings page's sheets, since the chips may sit in a scrolled list.
        createPortal(
          <div className={`fixed inset-0 z-50 mx-auto max-w-[420px] ${open ? '' : 'pointer-events-none'}`}>
            <Sheet open={open} onClose={() => setOpen(false)} title="Graded answer">
              <p className="mt-2 text-[15px] leading-relaxed text-[#444]">
                In your graded answer, each word will be a coloured chip. Green is correct, red is incorrect, and grey is missing.
              </p>
              <WordChips diffs={EXAMPLE} info={false} className="mt-3 rounded-xl bg-card p-4 text-[15px] leading-[1.8]" />
            </Sheet>
          </div>,
          document.body,
        )}
    </div>
  );
}
