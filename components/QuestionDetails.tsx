'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { getAllQuestions, goesAt, loadProgress, MARK_LABELS, questionMark, type Attempt, type ProgressState } from '@/lib/progressStore';
import { loadSessions } from '@/lib/sessionStore';
import { MARK_STYLE } from './markStyles';
import { Medal } from './Medal';
import { WordChips } from './WordChips';

const questions = getAllQuestions();
const dateOf = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** One answer: its time and grade. Tap it to see its chips and its session; older answers may have neither and just show their grade. */
function AnswerRow({ h, session, onOpenSession }: { h: Attempt; session: string | null; onOpenSession: (id: string) => void }) {
  const opens = !!(h.chips || session);
  return (
    <details className="group">
      <summary
        className={`flex list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden ${opens ? 'cursor-pointer' : 'pointer-events-none'}`}
      >
        <span className="text-muted">{dateOf(h.at)}</span>
        <span className="flex items-center gap-1">
          <span className={`font-semibold ${MARK_STYLE[h.level].text}`}>{MARK_LABELS[h.level]}</span>
          {opens && <ChevronDown size={16} aria-hidden className="text-muted transition-transform group-open:rotate-180" />}
        </span>
      </summary>
      {h.chips && (
        <WordChips
          diffs={h.chips.map(([op, word]) => ({ op, word }))}
          info={false}
          className="mt-2 rounded-xl bg-card p-3 text-[15px] leading-[1.8]"
        />
      )}
      {session && (
        <button
          onClick={() => onOpenSession(session)}
          className="press-tint ml-auto mt-1.5 flex cursor-pointer items-center gap-0.5 border-0 bg-transparent py-1 text-sm font-medium text-accent"
        >
          View session
          <ChevronRight size={16} strokeWidth={2.25} aria-hidden />
        </button>
      )}
    </details>
  );
}

/** The question's medal, how many times it has been answered and the grade and time of each answer, newest first; tap one to see its chips. */
export function AnswerHistory({ progress, id, onOpenSession }: { progress: ProgressState; id: number; onOpenSession: (id: string) => void }) {
  const [sessionIds] = useState(() => new Set(loadSessions().map((s) => s.id)));
  const stats = progress.questions[id];
  const mark = questionMark(progress, id);
  const goes = goesAt(stats);
  const history = [...(stats?.history ?? [])].reverse();
  const untracked = (stats?.attempts ?? 0) - history.length;
  return (
    <div className="text-[15px] text-ink">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          {/* No label once its grade has gone: "Not tried" would sit beside how many times it was answered. */}
          {(mark !== 'new' || !stats) && (
            <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${MARK_STYLE[mark].tile}`}>{MARK_LABELS[mark]}</span>
          )}
          {goes && (
            <span className="text-[13px] text-muted">
              until {new Date(goes).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          )}
        </span>
        <span className="text-[13px] text-muted">
          {stats ? `Answered ${stats.attempts} time${stats.attempts === 1 ? '' : 's'}` : 'Not answered yet'}
        </span>
      </div>
      {history.length > 0 && (
        <ol className="mt-2.5">
          {history.map((h, i) => (
            <li key={i} className="border-b border-line py-1.5 text-sm last:border-b-0">
              <AnswerRow h={h} session={h.session && sessionIds.has(h.session) ? h.session : null} onOpenSession={onOpenSession} />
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
export function QuestionDetails({
  id,
  onBack,
  onOpenSession,
  onStart,
}: {
  id: number;
  onBack: () => void;
  onOpenSession: (id: string) => void;
  /** Practise this question (shown on a wide screen, where there's room beside the answers). */
  onStart: (id: number) => void;
}) {
  const [progress, setProgress] = useState<ProgressState | null>(null);
  useEffect(() => setProgress(loadProgress()), []);
  // The proof texts, shown under the answer on a wide screen.
  const [refs, setRefs] = useState<string[][]>([]);
  useEffect(() => {
    import('@/lib/scripture.json').then((m) => setRefs((m.default as Record<string, string[][]>)[id] ?? []));
  }, [id]);
  const q = questions.find((x) => x.id === id)!;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-page">
      {/* On a wide screen: the question and its answer on the left, your answers to it on the right. */}
      <div className="mx-auto max-w-[420px] px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-4 lg:grid lg:max-w-[1280px] lg:grid-cols-2 lg:items-start lg:gap-x-16 lg:px-10 lg:pt-10">
        <div>
          <button onClick={onBack} aria-label="Back" className="press-icon -ml-2 cursor-pointer border-0 bg-transparent p-1 text-ink">
            <ChevronLeft size={26} />
          </button>
          <h1 className="mt-2 flex items-start gap-3 text-xl font-semibold leading-snug text-ink lg:text-2xl">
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
          <div className="hidden lg:block">
            <p className="mt-4 border-l-[3px] border-line py-1 pl-4 text-[17px] leading-relaxed text-[#444]">{q.answer}</p>
            <button
              onClick={() => onStart(id)}
              className="mt-6 h-[50px] w-full max-w-[320px] cursor-pointer rounded-full border-0 bg-accent text-base font-semibold text-white"
            >
              Practise this question
            </button>
            {refs.length > 0 && (
              <div className="mt-8">
                <h2 className="mb-1 text-[11px] uppercase tracking-[1.2px] text-muted">Proof texts</h2>
                {refs.map(([ref, verse]) => (
                  <p key={ref} className="py-1.5 text-sm text-ink">
                    {ref}
                    <span className="mt-0.5 block leading-relaxed text-[#666]">{verse}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 lg:mt-14">
          <h2 className="mb-3 hidden text-[11px] uppercase tracking-[1.2px] text-muted lg:block">Your answers</h2>
          {progress && <AnswerHistory progress={progress} id={id} onOpenSession={onOpenSession} />}
        </div>
      </div>
    </div>
  );
}
