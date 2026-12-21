'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, History, Medal, Mic, MoreHorizontal, RotateCcw, ShieldCheck, Wrench, type LucideIcon } from 'lucide-react';
import { MARK_LABELS, MARK_BLURBS, resetProgress } from '@/lib/progressStore';
import { clearSessions } from '@/lib/sessionStore';
import { gradeAnswer } from '@/lib/scoring';
import { MARK_STYLE } from './markStyles';
import { Sheet, SettingsSheet } from './SettingsSheet';
import { WordChips } from './WordChips';
import { MicTest } from './MicTest';
import { PrivacyPolicy } from './PrivacyPolicy';

type Open = 'options' | 'grading' | 'mic' | 'privacy' | 'reset' | null;

// The grading guide's examples, Gold to no grade, all answers to Q1 ("Man's chief end is to glorify God, and to enjoy
// him for ever."). Graded by the real grader, so the chips and feedback always match the app's.
const GRADING_EXAMPLES = [
  {
    takes: 'Every word of the answer, in order. Spelling, spacing ("forever"), punctuation and hesitations ("um") are forgiven.',
    said: 'Mans chief end is um to glorify God and to enjoy him forever',
  },
  {
    takes: "The catechism's own key words, in its order. Small words around them can slip.",
    said: 'The chief end of man is to glorify God and to enjoy him for ever',
  },
  {
    takes: 'Every key idea, in any order, in your own words. "Praise" counts for "glorify", "the Bible" for "the Word of God".',
    said: 'We are made to praise God and delight in him always',
  },
  {
    takes: 'A key idea is missing, or a "not" or "never" was added that turns the meaning round.',
    said: "Man's chief end is to glorify God and to enjoy him",
  },
].map((e) => {
  const g = gradeAnswer({ id: 1 }, e.said);
  return { ...e, level: g.level, diffs: g.diffs, feedback: g.feedback };
});

// Groups of rows, as in design/home/home-v2.html.
// A row with `page` opens a page drawn over Settings instead of a sheet.
type Row =
  | { id: Exclude<Open, null>; label: string; icon: LucideIcon; danger?: boolean }
  | { page: 'history' | 'developer'; label: string; icon: LucideIcon };
const GROUPS: [string, Row[]][] = [
  [
    'Learning',
    [
      { id: 'options', label: 'Learning options', icon: MoreHorizontal },
      { id: 'grading', label: 'How grading works', icon: Medal },
      { page: 'history', label: 'Session history', icon: History },
    ],
  ],
  ['Help', [{ id: 'mic', label: 'Microphone test', icon: Mic }]],
  ['About', [{ id: 'privacy', label: 'Privacy policy', icon: ShieldCheck }]],
  ['Developer', [{ page: 'developer', label: 'Developer area', icon: Wrench }]],
  ['Danger zone', [{ id: 'reset', label: 'Reset progress', icon: RotateCcw, danger: true }]],
];

/** The Settings page: a list of rows, each opening a sheet. */
export function SettingsScreen({
  onBack,
  onOpenHistory,
  onOpenDeveloper,
}: {
  onBack: () => void;
  onOpenHistory: () => void;
  onOpenDeveloper: () => void;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [armed, setArmed] = useState(false); // Reset needs a second tap
  const close = () => {
    setOpen(null);
    setArmed(false);
  };

  const reset = () => {
    if (!armed) return setArmed(true);
    resetProgress();
    clearSessions();
    onBack(); // Home shows the cleared window
  };

  return (
    <div className="flex flex-col">
      <div className="-ml-3 flex h-10 items-center gap-1.5">
        <button
          onClick={onBack}
          aria-label="Back"
          className="press-icon flex h-11 w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-accent"
        >
          <ChevronLeft size={26} strokeWidth={2.25} aria-hidden />
        </button>
        <h1 className="text-xl font-semibold text-ink">Settings</h1>
      </div>

      {GROUPS.map(([name, rows]) => (
        <section key={name}>
          <h2 className="mb-1 mt-[22px] text-[11px] uppercase tracking-[1.2px] text-muted">{name}</h2>
          {rows.map((row) => {
            const { label, icon: Icon } = row;
            const danger = 'danger' in row && row.danger;
            const className = `press-tint flex w-full cursor-pointer items-center gap-3 border-b border-line bg-transparent py-[13px] text-left text-base no-underline ${
              danger ? 'text-diff-bad' : 'text-ink'
            }`;
            const inner = (
              <>
                <Icon size={20} strokeWidth={2.25} className={`w-[22px] ${danger ? '' : 'text-accent'}`} aria-hidden />
                {label}
                <ChevronRight size={18} strokeWidth={2.25} className="ml-auto text-accent" aria-hidden />
              </>
            );
            return 'page' in row ? (
              <button key={row.page} onClick={row.page === 'history' ? onOpenHistory : onOpenDeveloper} className={className}>
                {inner}
              </button>
            ) : (
              <button key={row.id} onClick={() => setOpen(row.id)} className={className}>
                {inner}
              </button>
            );
          })}
        </section>
      ))}

      {/* The sheets are placed against the screen, not the page, which may be scrolled. */}
      <div className={`fixed inset-0 mx-auto max-w-[420px] ${open ? '' : 'pointer-events-none'}`}>
        <SettingsSheet open={open === 'options'} onClose={close} title="Learning options" />

        <Sheet open={open === 'grading'} onClose={close} title="How grading works">
          <div className="-mx-[22px] max-h-[70dvh] overflow-y-auto overscroll-contain px-[22px]">
            <p className="mt-2 text-[15px] leading-relaxed text-[#444]">
              Your answer is graded on its meaning, not just its words. Fixed rules, not an AI, do the grading, so the same answer always gets the
              same medal. Each answer gets the highest medal it reaches. These examples answer Q1, &ldquo;What is the chief end of man?&rdquo;
            </p>
            {GRADING_EXAMPLES.map((e) => (
              <section key={e.said} className="mt-4 border-t border-line pt-3">
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${MARK_STYLE[e.level].tile}`}>{MARK_LABELS[e.level]}</span>
                  <span className={`text-sm font-medium ${MARK_STYLE[e.level].text}`}>{MARK_BLURBS[e.level]}</span>
                </div>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{e.takes}</p>
                <p className="mt-2 text-[13px] text-muted">You say: &ldquo;{e.said}&rdquo;</p>
                <WordChips diffs={e.diffs} info={false} className="mt-1.5 rounded-xl bg-card p-3 text-[14px] leading-[1.8]" />
                {e.level !== 'gold' && <p className="mt-1.5 text-[13px] italic text-muted">{e.feedback}</p>}
              </section>
            ))}
            <p className="mt-4 border-t border-line pt-3 text-[13px] text-muted">
              Chips: green is correct, red is incorrect, grey is missing. Your window keeps the best medal each question has reached.
            </p>
          </div>
        </Sheet>

        <Sheet open={open === 'mic'} onClose={close} title="Microphone test">
          {open === 'mic' && <MicTest />}
        </Sheet>

        <Sheet open={open === 'privacy'} onClose={close} title="Privacy policy">
          <div className="-mx-[22px] max-h-[70dvh] overflow-y-auto overscroll-contain px-[22px]">
            <PrivacyPolicy />
          </div>
        </Sheet>

        <Sheet open={open === 'reset'} onClose={close} title="Reset progress">
          <p className="mt-3 text-[15px] text-ink">Clears every pane of your window, and your session history.</p>
          <button
            onClick={reset}
            className={`mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-[1.5px] border-diff-bad text-base font-medium ${
              armed ? 'bg-diff-bad text-white' : 'bg-white text-diff-bad'
            }`}
          >
            {armed ? 'Tap again to clear your window' : 'Reset progress'}
          </button>
        </Sheet>
      </div>
    </div>
  );
}
