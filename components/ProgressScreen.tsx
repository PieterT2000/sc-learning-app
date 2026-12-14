'use client';

import { useEffect, useState } from 'react';
import {
  getAllQuestions,
  getStats,
  getStatusCounts,
  isSlipping,
  loadProgress,
  MASTERY_SCORE,
  MASTERY_SESSIONS,
  MODE_NAMES,
  MODES,
  questionStatus,
  STATUS_BLURBS,
  STATUS_LABELS,
  todayKey,
  type ProgressState,
} from '@/lib/progressStore';
import { QUESTION_SETS } from '@/lib/questionSets';
import { STATUS_ORDER, STATUS_STYLE } from './statusStyles';
import type { StudyMode } from './HomeScreen';

// The seven standard WSC sections - the same "By theme" sets the picker offers.
const SECTIONS = QUESTION_SETS.filter((s) => s.group === 'By theme');

function practisedLabel(iso: string | null): string {
  if (!iso) return 'before progress was tracked by mode';
  const date = new Date(iso);
  const day = todayKey(date);
  if (day === todayKey()) return 'today';
  if (day === todayKey(new Date(Date.now() - 24 * 60 * 60 * 1000))) return 'yesterday';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ProgressScreen({
  initialMode,
  onBack,
  onPractiseSet,
}: {
  initialMode: StudyMode;
  onBack: () => void;
  /** Choose a question set for the next session and go back to Home. */
  onPractiseSet: (setId: string) => void;
}) {
  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // localStorage is client-only; read after mount.
  useEffect(() => {
    setProgress(loadProgress());
  }, []);

  if (!progress) return null;

  const questions = getAllQuestions();
  const total = questions.length;
  const counts = getStatusCounts(progress, mode);

  const stat = 'flex-1 rounded-xl bg-card px-1 py-2.5 text-center';
  const statValue = 'text-lg font-bold text-accent';
  const statLabel = 'text-[11px] leading-tight text-muted';

  const detail = (id: number) => {
    const q = questions.find((x) => x.id === id);
    if (!q) return null;
    const stats = getStats(progress, mode, id);
    const status = questionStatus(progress, mode, id);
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
          <span className={`rounded-md px-1.5 py-0.5 font-semibold ${STATUS_STYLE[status].pill}`}>
            {STATUS_LABELS[status]}
          </span>
          <span>{STATUS_BLURBS[status]}</span>
        </div>
        {isSlipping(progress, mode, id) && (
          <p className="mb-2 text-xs text-band-mid">
            Last attempt was {stats?.last}% — worth a refresh.
          </p>
        )}

        {stats ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] text-[#555]">
            <span>Best: {stats.best}%</span>
            <span>Last: {stats.last}%</span>
            <span>
              Passing sessions: {stats.passSessions.length}/{MASTERY_SESSIONS}
            </span>
            <span>Attempts: {stats.attempts}</span>
            <span className="col-span-2">Last practised: {practisedLabel(stats.lastAt)}</span>
          </div>
        ) : (
          <p className="text-[13px] text-muted">Not attempted in {MODE_NAMES[mode]} mode yet.</p>
        )}

        <div className="mt-3 flex gap-1.5 border-t border-t-[#ececec] pt-3">
          {MODES.map((m) => {
            const st = questionStatus(progress, m, id);
            return (
              <span
                key={m}
                className={`flex-1 rounded-md px-1 py-1 text-center text-[11px] font-semibold ${STATUS_STYLE[st].pill}`}
              >
                {MODE_NAMES[m]}: {STATUS_LABELS[st]}
              </span>
            );
          })}
        </div>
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

      <div className="mb-4 flex gap-1 rounded-xl bg-[#ecebe6] p-1">
        {MODES.map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            aria-pressed={m === mode}
            className={`flex-1 cursor-pointer rounded-lg border-0 py-2 text-sm font-semibold ${
              m === mode ? 'bg-white text-accent shadow-sm' : 'bg-transparent text-muted'
            }`}
          >
            {MODE_NAMES[m]}
          </button>
        ))}
      </div>

      <div className="text-xl font-semibold text-ink">
        {counts.mastered} of {total} mastered
      </div>
      <p className="mb-3 mt-1 text-[13px] leading-normal text-muted">
        In {MODE_NAMES[mode]} mode. A question is mastered after {MASTERY_SCORE}%+ in{' '}
        {MASTERY_SESSIONS} separate sessions.
      </p>
      <div className="flex h-2.5 overflow-hidden rounded bg-[#eee]">
        {STATUS_ORDER.filter((st) => st !== 'new').map((st) =>
          counts[st] > 0 ? (
            <span
              key={st}
              className={`h-full ${STATUS_STYLE[st].bar}`}
              style={{ width: `${(counts[st] / total) * 100}%` }}
            />
          ) : null
        )}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {STATUS_ORDER.map((st) => (
          <div key={st} className="flex items-start gap-1.5 text-xs leading-snug">
            <span
              className={`mt-[3px] inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${STATUS_STYLE[st].dot}`}
            />
            <span>
              <span className="font-semibold text-ink">
                {counts[st]} {STATUS_LABELS[st].toLowerCase()}
              </span>
              <span className="block text-[11px] text-muted">{STATUS_BLURBS[st]}</span>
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
        const ids: number[] = [];
        for (let i = section.from; i <= section.to; i++) ids.push(i);
        const sectionCounts = getStatusCounts(progress, mode, ids);
        // "Foundations & Nature of God (Q1-12)" -> just the title
        const title = section.label.replace(/\s*\(Q[\d-]+\)$/, '');
        return (
          <section key={section.id} className="mt-4">
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold leading-snug text-ink">{title}</div>
                <div className="text-[11px] text-muted">
                  Q{section.from}–{section.to} · {sectionCounts.mastered}/{ids.length} mastered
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
              {ids.map((id) => {
                const st = questionStatus(progress, mode, id);
                const selected = selectedId === id;
                return (
                  <button
                    key={id}
                    onClick={() => setSelectedId(selected ? null : id)}
                    aria-label={`Question ${id}: ${STATUS_LABELS[st]}`}
                    aria-pressed={selected}
                    className={`relative flex aspect-square cursor-pointer items-center justify-center rounded-md border-0 p-0 text-[11px] font-semibold ${
                      STATUS_STYLE[st].tile
                    } ${selected ? 'ring-2 ring-accent ring-offset-1' : ''}`}
                  >
                    {id}
                    {isSlipping(progress, mode, id) && (
                      <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-band-mid" />
                    )}
                  </button>
                );
              })}
            </div>
            {selectedId !== null && ids.includes(selectedId) && detail(selectedId)}
          </section>
        );
      })}

      <p className="mt-5 text-[11px] leading-normal text-muted">
        <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-band-mid align-middle" />
        Mastered, but the last attempt dipped below {MASTERY_SCORE}%.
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
