'use client';

import { useEffect, useState } from 'react';
import {
  getAllQuestions,
  getMarkCounts,
  isSlipping,
  loadProgress,
  MARK_BLURBS,
  MARK_LABELS,
  questionMark,
  todayKey,
  type ProgressState,
} from '@/lib/progressStore';
import { LEVEL_LABELS } from '@/lib/scoring';
import { QUESTION_SETS } from '@/lib/questionSets';
import { MARK_ORDER, MARK_STYLE } from './markStyles';
import { QuestionBar } from './QuestionBar';

// The seven standard WSC sections - the same "By theme" sets the picker offers.
const SECTIONS = QUESTION_SETS.filter((s) => s.group === 'By theme');

function practisedLabel(iso: string | null): string {
  if (!iso) return 'before this version';
  const date = new Date(iso);
  const day = todayKey(date);
  if (day === todayKey()) return 'today';
  if (day === todayKey(new Date(Date.now() - 24 * 60 * 60 * 1000))) return 'yesterday';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Questions answered to any level. */
function completedCount(counts: ReturnType<typeof getMarkCounts>): number {
  return counts.bronze + counts.silver + counts.gold;
}

export function ProgressScreen({
  onBack,
  onPractiseSet,
}: {
  onBack: () => void;
  /** Choose a question set for the next session and go back to Home. */
  onPractiseSet: (setId: string) => void;
}) {
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // localStorage is client-only; read after mount.
  useEffect(() => {
    setProgress(loadProgress());
  }, []);

  if (!progress) return null;

  const questions = getAllQuestions();
  const ids = questions.map((q) => q.id);
  const counts = getMarkCounts(progress);

  const stat = 'flex-1 rounded-xl bg-card px-1 py-2.5 text-center';
  const statValue = 'text-lg font-bold text-accent';
  const statLabel = 'text-[11px] leading-tight text-muted';

  const detail = (id: number) => {
    const q = questions.find((x) => x.id === id);
    if (!q) return null;
    const stats = progress.questions[id];
    const mark = questionMark(progress, id);
    return (
      <div className="mb-2 mt-3 rounded-xl border border-line bg-white p-4">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-xs font-bold tracking-[0.5px] text-accent">QUESTION {q.id}</span>
          <button
            onClick={() => setSelectedId(null)}
            aria-label="Close"
            className="cursor-pointer border-0 bg-transparent p-0 text-base leading-none text-muted"
          >
            ×
          </button>
        </div>
        <div className="mb-2 text-[15px] font-semibold leading-snug text-ink">{q.question}</div>
        <div className="mb-3 rounded-lg bg-accent-soft p-3 text-[13px] leading-relaxed text-[#444]">
          {q.answer}
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className={`rounded-md px-1.5 py-0.5 font-semibold ${MARK_STYLE[mark].tile}`}>
            {MARK_LABELS[mark]}
          </span>
          <span>{MARK_BLURBS[mark]}</span>
        </div>

        {stats && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] text-[#555]">
            <span>Last attempt: {LEVEL_LABELS[stats.last]}</span>
            <span>Attempts: {stats.attempts}</span>
            <span className="col-span-2">Last practised: {practisedLabel(stats.lastAt)}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between pb-5 pt-3 text-xs text-muted">
        <button
          onClick={onBack}
          className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-accent"
        >
          &larr; Home
        </button>
        <span>Progress</span>
      </div>

      <div className="mb-2 text-xl font-semibold text-ink">
        {completedCount(counts)} of {questions.length} completed
      </div>
      <QuestionBar ids={ids} progress={progress} />
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {MARK_ORDER.map((m) => (
          <div key={m} className="flex items-start gap-1.5 text-xs leading-snug">
            <span
              className={`mt-[3px] inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${MARK_STYLE[m].fill}`}
            />
            <span>
              <span className="font-semibold text-ink">
                {counts[m]} {MARK_LABELS[m].toLowerCase()}
              </span>
              <span className="block text-[11px] text-muted">{MARK_BLURBS[m]}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-2">
        <div className={stat}>
          <div className={statValue}>{progress.sessionsCompleted}</div>
          <div className={statLabel}>sessions finished</div>
        </div>
        <div className={stat}>
          <div className={statValue}>{progress.totalAttempts}</div>
          <div className={statLabel}>answers given</div>
        </div>
      </div>

      <p className="mb-1 mt-5 text-xs text-muted">Tap a number to see that question.</p>

      {SECTIONS.map((section) => {
        const sectionIds: number[] = [];
        for (let i = section.from; i <= section.to; i++) sectionIds.push(i);
        const done = completedCount(getMarkCounts(progress, sectionIds));
        // "Foundations & Nature of God (Q1-12)" -> just the title
        const title = section.label.replace(/\s*\(Q[\d-]+\)$/, '');
        return (
          <section key={section.id} className="mt-4">
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold leading-snug text-ink">{title}</div>
                <div className="text-[11px] text-muted">
                  Q{section.from}–{section.to} · {done}/{sectionIds.length} completed
                </div>
              </div>
              <button
                onClick={() => onPractiseSet(section.id)}
                className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-accent"
              >
                Practise ›
              </button>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {sectionIds.map((id) => {
                const mark = questionMark(progress, id);
                const selected = selectedId === id;
                return (
                  <button
                    key={id}
                    onClick={() => setSelectedId(selected ? null : id)}
                    aria-label={`Question ${id}: ${MARK_LABELS[mark]}`}
                    aria-pressed={selected}
                    className={`relative flex aspect-square cursor-pointer items-center justify-center rounded-md border-0 p-0 text-[11px] font-semibold ${
                      MARK_STYLE[mark].tile
                    } ${selected ? 'ring-2 ring-accent ring-offset-1' : ''}`}
                  >
                    {id}
                    {isSlipping(progress, id) && (
                      <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-white ring-1 ring-ink" />
                    )}
                  </button>
                );
              })}
            </div>
            {selectedId !== null && sectionIds.includes(selectedId) && detail(selectedId)}
          </section>
        );
      })}

      <p className="mt-5 text-[11px] leading-normal text-muted">
        <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-white align-middle ring-1 ring-ink" />{' '}
        The last attempt was below your best.
      </p>

      <button
        onClick={onBack}
        className="mt-6 w-full cursor-pointer rounded-2xl border-0 bg-accent py-4 text-base font-semibold text-white"
      >
        Done
      </button>
    </div>
  );
}
