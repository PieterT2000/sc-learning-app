'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { getAllQuestions, loadProgress, MARK_LABELS, questionMark, type ProgressState } from '@/lib/progressStore';
import { MARK_STYLE } from './markStyles';
import { Medal } from './Medal';
import { WordChips } from './WordChips';

const questions = getAllQuestions();
const dateOf = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** The question's medal, how many times it has been answered and the grade and time of each answer, newest first; tap one to see its chips. */
export function AnswerHistory({ progress, id }: { progress: ProgressState; id: number }) {
  const stats = progress.questions[id];
  const mark = questionMark(progress, id);
  const history = [...(stats?.history ?? [])].reverse();
  const untracked = (stats?.attempts ?? 0) - history.length;
  return (
    <div className="text-[15px] text-ink">
      <div className="flex items-center justify-between gap-3">
        <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${MARK_STYLE[mark].tile}`}>{MARK_LABELS[mark]}</span>
        <span className="text-[13px] text-muted">
          {stats ? `Answered ${stats.attempts} time${stats.attempts === 1 ? '' : 's'}` : 'Not answered yet'}
        </span>
      </div>
      {history.length > 0 && (
        <ol className="mt-2.5">
          {history.map((h, i) => (
            <li key={i} className="border-b border-line py-1.5 text-sm last:border-b-0">
              {/* Tap an answer to see its chips; answers from before chips were kept just show their grade. */}
              <details className="group">
                <summary
                  className={`flex list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden ${h.chips ? 'cursor-pointer' : 'pointer-events-none'}`}
                >
                  <span className="text-muted">{dateOf(h.at)}</span>
                  <span className="flex items-center gap-1">
                    <span className={`font-semibold ${MARK_STYLE[h.level].text}`}>{MARK_LABELS[h.level]}</span>
                    {h.chips && <ChevronDown size={16} aria-hidden className="text-muted transition-transform group-open:rotate-180" />}
                  </span>
                </summary>
                {h.chips && (
                  <WordChips
                    diffs={h.chips.map(([op, word]) => ({ op, word }))}
                    info={false}
                    className="mt-2 rounded-xl bg-card p-3 text-[15px] leading-[1.8]"
                  />
                )}
              </details>
            </li>
          ))}
        </ol>
      )}
      {untracked > 0 && (
        <p className="mt-2 text-[13px] text-muted">
          {untracked} earlier attempt{untracked === 1 ? ' was' : 's were'} made before grades were kept for each one.
        </p>
      )}
    </div>
  );
}

/**
 * A question's answer history on a page of its own, opened from the Catechism
 * page. Drawn over it, so Back returns to the question as it was left.
 */
export function QuestionDetails({ id, onBack }: { id: number; onBack: () => void }) {
  const [progress, setProgress] = useState<ProgressState | null>(null);
  useEffect(() => setProgress(loadProgress()), []);
  const q = questions.find((x) => x.id === id)!;

  return (
    <div className="fixed inset-0 z-50 mx-auto max-w-[420px] overflow-y-auto bg-page px-6 pb-10 pt-4">
      <button onClick={onBack} aria-label="Back" className="press-icon -ml-2 cursor-pointer border-0 bg-transparent p-1 text-ink">
        <ChevronLeft size={26} />
      </button>
      <h1 className="mt-2 flex items-start gap-3 text-xl font-semibold leading-snug text-ink">
        {/* No medal until it has been answered. */}
        {progress && questionMark(progress, id) !== 'new' && (
          <span className="mt-0.5">
            <Medal level={questionMark(progress, id)} size={26} />
          </span>
        )}
        <span>
          <span className="text-accent">{id}.</span> {q.question}
        </span>
      </h1>

      <div className="mt-6">
        {progress && <AnswerHistory progress={progress} id={id} />}
      </div>
    </div>
  );
}
