import { LEVEL_BLURBS, LEVEL_LABELS, type Grade, type WordOp } from '@/lib/scoring';
import { MARK_STYLE } from './markStyles';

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

/** The level reached, the explanation, and the green/red word comparison. */
export function DiffResult({ transcript, result }: { transcript: string; result: Grade }) {
  const style = MARK_STYLE[result.level];

  return (
    <div>
      <div className="mb-4 mt-2 text-center">
        <div className={`mx-auto mb-2 h-2 w-24 rounded-full ${style.fill}`} />
        <p className={`text-2xl font-bold ${style.text}`}>{LEVEL_LABELS[result.level]}</p>
        <p className="text-[13px] text-muted">{LEVEL_BLURBS[result.level]}</p>
      </div>

      <div className="my-4 rounded-r-xl border-l-[3px] border-accent bg-accent-soft p-4 text-sm leading-relaxed text-[#444]">
        <div className="mb-1.5 text-[11px] font-semibold tracking-[1px] text-accent">FEEDBACK</div>
        {result.feedback}
      </div>

      <div className="mb-1.5 text-xs font-semibold tracking-[1px] text-muted">YOUR ANSWER</div>
      <WordChips diffs={result.diffs} />
      <p className="mb-2 text-[13px] text-muted">
        You said: “{transcript || '(nothing captured)'}”
      </p>
    </div>
  );
}
