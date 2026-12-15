import type { WordOp } from '@/lib/scoring';

const CHIP_BASE = 'mr-1 inline-block rounded px-1 py-0.5';

// op  0 -> matched                 (green chip)
// op  1 -> extra word the user said (red chip, struck through)
// op -1 -> word the user missed     (faded red chip, bracketed)
export function WordChips({
  diffs,
  className = 'mb-3 rounded-xl bg-card p-5 text-base leading-[1.8]',
}: {
  diffs: Array<{ op: WordOp; word: string }>;
  className?: string;
}) {
  return (
    <p className={className}>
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
    </p>
  );
}
