'use client';

import { useMemo } from 'react';
import { Flag, X } from 'lucide-react';
import { LEVEL_NAMES, reportKey, removeReports, setExpected, type GradeReport } from '@/lib/gradeReport';
import { getAllQuestions } from '@/lib/progressStore';
import { gradeAnswer, type Level } from '@/lib/scoring';
import { MARK_STYLE } from './markStyles';
import { Medal } from './Medal';
import { WordChips } from './WordChips';

const CHOICES: readonly Level[] = ['gold', 'silver', 'bronze', 'none'];

/**
 * The flagged grades waiting to be sent, at the top of the review page's list: the question, the
 * graded answer and its grade, what it should have been (optional), and one Send for the lot
 * (lib/gradeReport.ts). The review page holds how the send is going, so it isn't forgotten when this list is scrolled away from.
 */
export type SendState = 'idle' | 'sending' | 'sent' | 'failed';

export function GradeReports({
  reports,
  state,
  onChange,
  onSend,
}: {
  reports: GradeReport[];
  state: SendState;
  onChange: (reports: GradeReport[]) => void;
  onSend: () => void;
}) {
  // The chips aren't kept with a report: grading the same words again gives them.
  const items = useMemo(
    () =>
      reports.map((r) => ({
        r,
        question: getAllQuestions().find((q) => q.id === r.questionId)?.question,
        diffs: gradeAnswer({ id: r.questionId }, r.transcript).diffs,
      })),
    [reports]
  );

  if (!reports.length) {
    return state === 'sent' ? (
      <p className="mt-3 rounded-2xl bg-diff-ok-bg p-3 text-center text-sm font-medium text-diff-ok" role="status">
        Report sent. Thank you.
      </p>
    ) : null;
  }

  return (
    <section className="mt-3 rounded-2xl border-[1.5px] border-line bg-card p-3">
      <h3 className="m-0 flex items-center gap-1.5 text-[14px] font-semibold text-ink">
        <Flag size={16} strokeWidth={2.25} aria-hidden /> Grades to report ({reports.length})
      </h3>
      <ul className="mt-2 space-y-4">
        {items.map(({ r, question, diffs }) => {
          const key = reportKey(r);
          return (
            <li key={key} className="border-t border-line pt-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] text-muted">Question {r.questionId}</div>
                  <p className="m-0 mt-0.5 text-[16px] font-semibold leading-snug text-ink">{question}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onChange(removeReports([r]))}
                  aria-label={`Don't report question ${r.questionId}`}
                  className="-mr-1 -mt-1 flex h-8 w-8 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-muted"
                >
                  <X size={16} strokeWidth={2.25} aria-hidden />
                </button>
              </div>
              <WordChips diffs={diffs} info={false} className="mt-2 break-words text-[15px] leading-[1.8]" />
              <div className="mt-3 flex items-center gap-2.5">
                <Medal level={r.level} size={36} />
                <div>
                  <div className="text-[12px] text-muted">Grade given</div>
                  <div className={`text-[20px] font-bold leading-tight ${MARK_STYLE[r.level].text}`}>{LEVEL_NAMES[r.level]}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label={`What question ${r.questionId} should have been graded`}>
                <span className="text-[13px] text-muted">Should be:</span>
                {CHOICES.filter((l) => l !== r.level).map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={r.expected === l}
                    onClick={() => onChange(setExpected(key, r.expected === l ? undefined : l))}
                    className={`cursor-pointer rounded-full border-[1.5px] px-2.5 py-1 text-[13px] ${
                      r.expected === l ? 'border-accent bg-accent text-white' : 'border-line bg-white text-ink'
                    }`}
                  >
                    {LEVEL_NAMES[l]}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {state === 'failed' && (
        <p className="mt-2 text-[13px] leading-snug text-diff-bad" role="alert">
          Couldn&rsquo;t send. Your reports are kept on this device; try again later.
        </p>
      )}
      <button
        type="button"
        data-tip="send"
        onClick={onSend}
        disabled={state === 'sending'}
        className="mt-3 flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[14px] border-0 bg-accent text-base font-medium text-white disabled:opacity-60"
      >
        {state === 'sending' ? 'Sending…' : reports.length === 1 ? 'Send report' : `Send ${reports.length} reports`}
      </button>
    </section>
  );
}
