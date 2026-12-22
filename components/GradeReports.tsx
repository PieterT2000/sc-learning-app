'use client';

import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { LEVEL_NAMES, reportKey, removeReports, sendReports, setExpected, type GradeReport } from '@/lib/gradeReport';
import type { Level } from '@/lib/levels';
import { SUPPORT_EMAIL } from '@/lib/support';

const CHOICES: readonly Level[] = ['gold', 'silver', 'bronze', 'none'];

/**
 * The flagged grades waiting to be sent, at the top of the review page's list: what each one was,
 * what it should have been (optional), and one Send for the lot (lib/gradeReport.ts).
 */
export function GradeReports({ reports, onChange }: { reports: GradeReport[]; onChange: (reports: GradeReport[]) => void }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  if (!reports.length) {
    return state === 'sent' ? (
      <p className="mt-3 rounded-2xl bg-diff-ok-bg p-3 text-center text-sm font-medium text-diff-ok" role="status">
        Report sent. Thank you.
      </p>
    ) : null;
  }

  const send = async () => {
    setState('sending');
    const sending = reports;
    if (await sendReports(sending)) {
      onChange(removeReports(sending));
      setState('sent');
    } else {
      setState('failed');
    }
  };

  return (
    <section className="mt-3 rounded-2xl border-[1.5px] border-line bg-card p-3">
      <h3 className="m-0 flex items-center gap-1.5 text-[14px] font-semibold text-ink">
        <Flag size={16} strokeWidth={2.25} aria-hidden /> Grades to report ({reports.length})
      </h3>
      <ul className="mt-2 space-y-3">
        {reports.map((r) => {
          const key = reportKey(r);
          return (
            <li key={key} className="border-t border-line pt-2">
              <div className="flex items-center justify-between gap-2 text-[13px] text-muted">
                <span>
                  Question {r.questionId} · graded {LEVEL_NAMES[r.level]}
                </span>
                <button
                  type="button"
                  onClick={() => onChange(removeReports([r]))}
                  aria-label={`Don't report question ${r.questionId}`}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-muted"
                >
                  <X size={16} strokeWidth={2.25} aria-hidden />
                </button>
              </div>
              <p className="line-clamp-2 break-words text-[14px] leading-snug text-ink">“{r.transcript}”</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label={`What question ${r.questionId} should have been graded`}>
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
      <button
        type="button"
        onClick={send}
        disabled={state === 'sending'}
        className="mt-3 flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[14px] border-0 bg-accent text-base font-medium text-white disabled:opacity-60"
      >
        {state === 'sending' ? 'Sending…' : reports.length === 1 ? 'Send report' : `Send ${reports.length} reports`}
      </button>
      {state === 'failed' && (
        <p className="mt-2 text-[13px] leading-snug text-diff-bad" role="alert">
          Couldn&rsquo;t send. Your reports are kept on this device; try again later.
        </p>
      )}
      <p className="mt-2 text-[12px] leading-snug text-muted">
        Emails the question number, what you said or typed, and the grades to {SUPPORT_EMAIL}. No audio or progress. Nothing is sent until you tap Send.
      </p>
    </section>
  );
}
