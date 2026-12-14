'use client';

import { useState } from 'react';
import type { ScoreResult } from '@/lib/scoring';
import {
  MASTERY_SCORE,
  MASTERY_SESSIONS,
  MODE_NAMES,
  STATUS_LABELS,
  type MasteryStatus,
} from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { DiffResult } from './DiffResult';
import { STATUS_STYLE } from './statusStyles';
import type { StudyMode } from './HomeScreen';

const RANK: Record<MasteryStatus, number> = { new: 0, learning: 1, familiar: 2, mastered: 3 };

/** Short score label: Hard shows its percentage; Easy/Medium show pass or key-word coverage. */
function scoreLabel(result: ScoreResult): string {
  if (result.mode === 'hard') return `${result.scorePercent}%`;
  if (result.wordPerfect) return 'Word perfect';
  if (result.passed) return 'Passed';
  return `${result.keyWordsMatched}/${result.keyWordsTotal} key words`;
}

export function SessionSummary({
  mode,
  answers,
  totalQuestions,
  completed,
  onPractiseAgain,
  onDone,
}: {
  mode: StudyMode;
  answers: SessionAnswer[];
  totalQuestions: number;
  completed: boolean;
  onPractiseAgain: (ids: number[]) => void;
  onDone: () => void;
}) {
  const [openId, setOpenId] = useState<number | null>(null);

  const passed = answers.filter((a) => a.percent >= MASTERY_SCORE);
  const toRevisit = answers
    .filter((a) => a.percent < MASTERY_SCORE)
    .sort((a, b) => a.percent - b.percent);
  const newlyMastered = answers.filter((a) => a.after === 'mastered' && a.before !== 'mastered');
  const movedUp = answers.filter((a) => a.after !== 'mastered' && RANK[a.after] > RANK[a.before]);
  const average = Math.round(
    answers.reduce((sum, a) => sum + a.percent, 0) / Math.max(1, answers.length)
  );

  // Revisit first (weakest at the top), then the rest in the order asked.
  const ordered = [...toRevisit, ...passed];

  const stat = 'flex-1 rounded-xl bg-card px-2 py-3 text-center';
  const statValue = 'text-[22px] font-bold text-accent';
  const statLabel = 'mt-0.5 text-[11px] text-muted';

  return (
    <div>
      <div className="flex justify-between pb-4 pt-3 text-xs text-muted">
        <span>{completed ? 'Session complete' : 'Session ended early'}</span>
        <span>{MODE_NAMES[mode]} Mode</span>
      </div>

      <h1 className="mb-1 text-2xl font-bold text-ink">
        {completed ? 'Well done' : 'Here’s how it went'}
      </h1>
      <p className="mb-5 text-sm leading-normal text-muted">
        {answers.length} of {totalQuestions} question{totalQuestions === 1 ? '' : 's'} answered.
      </p>

      <div className="flex gap-2">
        <div className={stat}>
          <div className={statValue}>
            {passed.length}/{answers.length}
          </div>
          <div className={statLabel}>{mode === 'hard' ? `${MASTERY_SCORE}%+` : 'passed'}</div>
        </div>
        {mode === 'hard' && (
          <div className={stat}>
            <div className={statValue}>{average}%</div>
            <div className={statLabel}>average</div>
          </div>
        )}
      </div>

      {newlyMastered.length > 0 && (
        <div className="mt-4 rounded-xl border-l-[3px] border-band-good bg-band-good/10 p-4 text-sm leading-relaxed text-[#2b6b60]">
          <div className="mb-1 text-[11px] font-semibold tracking-[1px]">NEWLY MASTERED</div>
          {newlyMastered.map((a) => `Q${a.question.id}`).join(', ')}: {MASTERY_SCORE}%+ in{' '}
          {MASTERY_SESSIONS} sessions. 🎉
        </div>
      )}
      {movedUp.length > 0 && (
        <p className="mt-3 text-[13px] leading-normal text-muted">
          Moving up:{' '}
          {movedUp
            .map((a) => `Q${a.question.id} (${STATUS_LABELS[a.after].toLowerCase()})`)
            .join(', ')}
          .
        </p>
      )}

      <div className="mb-2 mt-6 text-xs font-semibold tracking-[1px] text-muted">
        {toRevisit.length > 0 ? `TO REVISIT (${toRevisit.length}) · THEN THE REST` : 'YOUR ANSWERS'}
      </div>
      <ul className="m-0 list-none p-0">
        {ordered.map((a) => {
          const open = openId === a.question.id;
          const weak = a.percent < MASTERY_SCORE;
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
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    weak ? 'bg-band-mid/15 text-band-mid' : 'bg-band-good/20 text-[#2b7a6d]'
                  }`}
                >
                  {scoreLabel(a.result)}
                </span>
              </button>
              {open && (
                <div className="pb-4">
                  <div className="mb-2 flex items-center gap-2 text-xs text-muted">
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-semibold ${STATUS_STYLE[a.after].pill}`}
                    >
                      {STATUS_LABELS[a.after]}
                    </span>
                    <span>in {MODE_NAMES[mode]}</span>
                  </div>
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
          Practise the {toRevisit.length} to revisit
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
