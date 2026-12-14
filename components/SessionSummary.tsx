'use client';

import { useState } from 'react';
import { LEVEL_LABELS, LEVEL_RANK, type Level } from '@/lib/scoring';
import { MARK_LABELS, MARK_RANK } from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { DiffResult } from './DiffResult';
import { MARK_STYLE } from './markStyles';

const LEVELS: readonly Level[] = ['gold', 'silver', 'bronze', 'none'];

export function SessionSummary({
  answers,
  totalQuestions,
  completed,
  onPractiseAgain,
  onDone,
}: {
  answers: SessionAnswer[];
  totalQuestions: number;
  completed: boolean;
  onPractiseAgain: (ids: number[]) => void;
  onDone: () => void;
}) {
  const [openId, setOpenId] = useState<number | null>(null);

  // Weakest first; equal levels stay in the order asked.
  const ordered = [...answers].sort(
    (a, b) => LEVEL_RANK[a.result.level] - LEVEL_RANK[b.result.level]
  );
  const movedUp = answers.filter(
    (a) => a.after !== 'none' && MARK_RANK[a.after] > MARK_RANK[a.before]
  );

  // Offer the ungraded ones first; with none of those, whatever is short of Gold.
  const ungraded = ordered.filter((a) => a.result.level === 'none');
  const toRevisit =
    ungraded.length > 0 ? ungraded : ordered.filter((a) => a.result.level !== 'gold');

  return (
    <div>
      <div className="pb-4 pt-3 text-xs text-muted">
        {completed ? 'Session complete' : 'Session ended early'}
      </div>

      <h1 className="mb-1 text-2xl font-bold text-ink">
        {completed ? 'Well done' : 'Here’s how it went'}
      </h1>
      <p className="mb-5 text-sm leading-normal text-muted">
        {answers.length} of {totalQuestions} question{totalQuestions === 1 ? '' : 's'} answered.
      </p>

      <div className="flex gap-2">
        {LEVELS.map((level) => (
          <div key={level} className="flex-1 overflow-hidden rounded-xl bg-card text-center">
            <div className={`h-1.5 ${MARK_STYLE[level].fill}`} />
            <div className="px-1 py-2.5">
              <div className="text-[22px] font-bold text-ink">
                {answers.filter((a) => a.result.level === level).length}
              </div>
              <div className="mt-0.5 text-[11px] text-muted">{LEVEL_LABELS[level]}</div>
            </div>
          </div>
        ))}
      </div>

      {movedUp.length > 0 && (
        <p className="mt-3 text-[13px] leading-normal text-muted">
          Moved up:{' '}
          {movedUp.map((a) => `Q${a.question.id} (${MARK_LABELS[a.after]})`).join(', ')}.
        </p>
      )}

      <div className="mb-2 mt-6 text-xs font-semibold tracking-[1px] text-muted">YOUR ANSWERS</div>
      <ul className="m-0 list-none p-0">
        {ordered.map((a) => {
          const open = openId === a.question.id;
          return (
            <li key={a.question.id} className="border-b border-b-[#ececec]">
              <button
                onClick={() => setOpenId(open ? null : a.question.id)}
                aria-expanded={open}
                className="flex w-full cursor-pointer items-start gap-2.5 border-0 bg-transparent py-3 text-left"
              >
                <span className="shrink-0 grow-0 basis-9 pt-[3px] text-xs font-bold text-accent">
                  Q{a.question.id}
                </span>
                <span className="flex-1 text-sm leading-snug text-ink">{a.question.question}</span>
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${MARK_STYLE[a.result.level].tile}`}
                >
                  {LEVEL_LABELS[a.result.level]}
                </span>
              </button>
              {open && (
                <div className="pb-4">
                  <DiffResult transcript={a.transcript} result={a.result} />
                  <div className="mt-3 rounded-xl bg-accent-soft p-3 text-[13px] leading-relaxed text-[#444]">
                    <div className="mb-1 text-[11px] font-semibold tracking-[1px] text-accent">
                      ANSWER
                    </div>
                    {a.question.answer}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-muted">
        Tap a question to see your answer compared word by word.
      </p>

      {toRevisit.length > 0 && (
        <button
          onClick={() => onPractiseAgain(toRevisit.map((a) => a.question.id))}
          className="mt-6 w-full cursor-pointer rounded-2xl border-0 bg-accent py-4 text-base font-semibold text-white"
        >
          Practise the {toRevisit.length} {ungraded.length > 0 ? 'with no grade' : 'below Gold'}
        </button>
      )}
      <button
        onClick={onDone}
        className={
          toRevisit.length > 0
            ? 'mt-2 w-full cursor-pointer rounded-xl border border-line bg-transparent py-3.5 text-sm font-semibold text-accent'
            : 'mt-6 w-full cursor-pointer rounded-2xl border-0 bg-accent py-4 text-base font-semibold text-white'
        }
      >
        Done
      </button>
    </div>
  );
}
