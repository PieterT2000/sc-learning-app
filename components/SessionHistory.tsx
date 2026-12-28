'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { getAllQuestions, MARK_LABELS } from '@/lib/progressStore';
import type { Level } from '@/lib/levels';
import { setsCovering } from '@/lib/questionSets';
import { catechism } from '@/lib/catechism';
import { HANDS_FREE_CONFIG } from '@/lib/handsFreeConfig';
import { loadSessions, unreached, type RunVia, type SessionOrigin, type SessionRecord, type SessionRun } from '@/lib/sessionStore';
import { MARK_STYLE } from './markStyles';
import { Sheet } from './SettingsSheet';
import { useWide } from '@/lib/useWide';

const ORIGIN: Record<SessionOrigin, string> = {
  'jump-in': 'Jump in',
  categories: 'Categories',
  catechism: 'the Catechism page',
  window: 'the window',
  rerun: 'Session history',
};
const VIA: Record<RunVia, string> = {
  start: 'Started',
  'retry-below-gold': 'Retry silver and below',
  'retry-ungraded': 'Retry ungraded',
  next: 'Next',
};
const LEVELS: Level[] = ['gold', 'silver', 'bronze', 'none'];

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const duration = (s: SessionRecord) => {
  const end = s.endedAt ?? s.runs.at(-1)?.events.at(-1)?.at;
  if (!end) return '';
  const secs = Math.round((Date.parse(end) - Date.parse(s.startedAt)) / 1000);
  return secs < 60 ? `${secs} sec` : `${Math.round(secs / 60)} min`;
};

/** A run's questions in the order first met, each with what happened to it: "Restarted · Gold". */
function questionLines(run: SessionRun): { q: number; notes: string[]; level?: Level }[] {
  const lines = new Map<number, { q: number; notes: string[]; level?: Level }>();
  for (const e of run.events) {
    const line = lines.get(e.q) ?? { q: e.q, notes: [] };
    lines.set(e.q, line);
    if (e.kind === 'answer') {
      if (line.level) line.notes.push(MARK_LABELS[line.level]); // answered again after a retry
      line.level = e.level;
      if (e.box) line.notes.push('Typed');
    } else line.notes.push({ skip: 'Skipped', restart: 'Restarted', retry: 'Retried', 'too-long': `Over ${HANDS_FREE_CONFIG.maxRecordingMin[catechism]} minutes`, 'cut-short': 'Tapped Next' }[e.kind]);
  }
  return [...lines.values()];
}

/** One session, in the sheet or (on a wide screen) beside the list: what it covered, each run and each question, and practising it again. */
function SessionDetail({
  s,
  inline = false,
  onOpenSets,
  onOpenQuestion,
  onRerun,
}: {
  s: SessionRecord;
  /** Beside the list, scrolling with the page, rather than scrolling inside a sheet. */
  inline?: boolean;
  onOpenSets: (setIds: string[]) => void;
  onOpenQuestion: (id: number) => void;
  onRerun: (s: SessionRecord) => void;
}) {
  // Where the session ended: each question's last grade in it.
  const last = new Map<number, Level>();
  for (const e of s.runs.flatMap((r) => r.events)) if (e.kind === 'answer') last.set(e.q, e.level);
  const answers = [...last.values()];
  const count = (l: Level) => answers.filter((a) => a === l).length;
  const finished = s.runs.at(-1)?.completed;
  return (
    <div className={inline ? '' : '-mx-[22px] max-h-[70dvh] overflow-y-auto overscroll-contain px-[22px]'}>
      <p className="text-[13px] text-muted">
        {day(s.startedAt)}, {time(s.startedAt)}
        {duration(s) && ` · ${duration(s)}`}
      </p>
      <p className="mt-0.5 text-[13px] text-muted">
        From {ORIGIN[s.from]} · {!s.endedAt ? 'the app was closed during it' : finished ? 'finished' : 'ended early'}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {answers.length ? (
          LEVELS.filter(count).map((l) => (
            <span key={l} className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${MARK_STYLE[l].tile}`}>
              {count(l)} {MARK_LABELS[l]}
            </span>
          ))
        ) : (
          <span className="text-[15px] text-ink">No answers</span>
        )}
      </div>

      {s.runs.map((r, i) => {
        const sets = setsCovering(r.ids);
        const missed = unreached(r);
        return (
          <section key={i} className="mt-4 border-t border-line pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[11px] uppercase tracking-[1.2px] text-muted">{VIA[r.via]}</h3>
              <span className="text-[13px] text-muted">{time(r.startedAt)}</span>
            </div>
            {/* The run's areas, opened chosen on Categories. */}
            <button
              onClick={() => onOpenSets(sets.map((x) => x.id))}
              className="press-tint mt-0.5 flex w-full cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-left text-base font-semibold text-ink"
            >
              {sets.map((x) => x.label).join(', ')}
              <ChevronRight size={16} strokeWidth={2.25} className="flex-none text-accent" aria-hidden />
            </button>
            <ol className="mt-1.5">
              {questionLines(r).map((l) => (
                <li key={l.q}>
                  <button
                    onClick={() => onOpenQuestion(l.q)}
                    className="press-tint flex w-full cursor-pointer items-center gap-3 border-0 border-b border-line bg-transparent py-2 text-left"
                  >
                    <span className="w-8 flex-none text-sm text-accent">Q{l.q}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{getAllQuestions()[l.q - 1]?.question}</span>
                      {l.notes.length > 0 && <span className="block text-[12px] text-muted">{l.notes.join(' · ')}</span>}
                    </span>
                    {l.level && <span className={`flex-none text-sm font-semibold ${MARK_STYLE[l.level].text}`}>{MARK_LABELS[l.level]}</span>}
                  </button>
                </li>
              ))}
            </ol>
            {missed.length > 0 && <p className="mt-1.5 text-[13px] text-muted">Not reached: {missed.map((q) => `Q${q}`).join(', ')}</p>}
          </section>
        );
      })}

      <button
        onClick={() => onRerun(s)}
        className="press-tint mt-5 flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border-0 bg-accent text-base font-medium text-white lg:max-w-[320px]"
      >
        <RotateCcw size={18} aria-hidden /> Practise this session again
      </button>
    </div>
  );
}

/**
 * Settings → Session history: every session, newest first, grouped by day, showing its title and
 * time. Tap one to open it in a sheet (SessionDetail).
 */
export function SessionHistory({
  focus,
  onBack,
  onOpenSets,
  onOpenQuestion,
  onRerun,
}: {
  /** A session to open straight away (from a question's answer history). */
  focus?: string;
  onBack: () => void;
  onOpenSets: (setIds: string[]) => void;
  onOpenQuestion: (id: number) => void;
  onRerun: (s: SessionRecord) => void;
}) {
  const [sessions, setSessions] = useState<SessionRecord[] | null>(null);
  useEffect(() => {
    setSessions(loadSessions().reverse());
  }, []);
  const wide = useWide();
  const [openId, setOpenId] = useState<string | null>(focus ?? null);
  // On a wide screen a session always shows beside the list: the one picked, or else the latest.
  const side = wide ? (sessions?.find((s) => s.id === openId) ?? sessions?.[0] ?? null) : null;
  // The sheet keeps showing its session while it slides away.
  const shown = useRef<SessionRecord | null>(null);
  const open = wide ? null : (sessions?.find((s) => s.id === openId) ?? null);
  if (open) shown.current = open;
  const focused = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    focused.current?.scrollIntoView({ block: 'center' });
  }, [sessions]);

  const days: [string, SessionRecord[]][] = [];
  for (const s of sessions ?? []) {
    const d = day(s.startedAt);
    if (days.at(-1)?.[0] === d) days.at(-1)![1].push(s);
    else days.push([d, [s]]);
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-page">
    {/* On a wide screen: the list on the left, the session picked beside it. */}
    <div className="mx-auto max-w-[420px] px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-4 lg:grid lg:max-w-[1280px] lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-x-16 lg:px-10 lg:pt-10">
      <div className="lg:sticky lg:top-10">
      <div className="-ml-3 flex h-10 items-center gap-1.5">
        <button
          onClick={onBack}
          aria-label="Back"
          className="press-icon flex h-11 w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-accent"
        >
          <ChevronLeft size={26} strokeWidth={2.25} aria-hidden />
        </button>
        <h1 className="text-xl font-semibold text-ink">Session history</h1>
      </div>

      {sessions?.length === 0 && <p className="mt-6 text-[15px] text-muted">No sessions yet. Each session you practise appears here.</p>}

      {days.map(([d, list]) => (
        <section key={d}>
          <h2 className="mb-1 mt-[22px] text-[11px] uppercase tracking-[1.2px] text-muted">{d}</h2>
          {list.map((s) => (
            <button
              key={s.id}
              ref={s.id === focus ? focused : undefined}
              onClick={() => setOpenId(s.id)}
              aria-current={s.id === side?.id || undefined}
              className={`press-tint flex w-full cursor-pointer items-center gap-3 border-0 border-b border-line py-[13px] text-left text-base text-ink lg:rounded-lg lg:border-b-0 lg:px-3 lg:py-2.5 ${
                s.id === side?.id ? 'bg-accent/10 font-semibold' : s.id === focus && !wide ? 'bg-accent-soft' : 'bg-transparent'
              }`}
            >
              <span className="min-w-0 flex-1 truncate">{s.runs[0]?.title}</span>
              <span className="flex-none text-[13px] font-normal text-muted">{time(s.startedAt)}</span>
              <ChevronRight size={18} strokeWidth={2.25} className="flex-none text-accent lg:hidden" aria-hidden />
            </button>
          ))}
        </section>
      ))}
      </div>

      {side && (
        <section aria-label={side.runs[0]?.title} className="max-w-[720px] pt-1">
          <h2 className="mb-1 text-2xl font-semibold text-ink">{side.runs[0]?.title}</h2>
          <SessionDetail s={side} inline onOpenSets={onOpenSets} onOpenQuestion={onOpenQuestion} onRerun={onRerun} />
        </section>
      )}
    </div>

      {/* As on Settings: the sheet is placed against the screen, not the page, which may be scrolled. */}
      <div className={`fixed inset-0 mx-auto max-w-[420px] lg:max-w-none ${open ? '' : 'pointer-events-none'}`}>
        <Sheet open={!!open} onClose={() => setOpenId(null)} title={shown.current?.runs[0]?.title ?? 'Session'}>
          {shown.current && <SessionDetail s={shown.current} onOpenSets={onOpenSets} onOpenQuestion={onOpenQuestion} onRerun={onRerun} />}
        </Sheet>
      </div>
    </div>
  );
}
