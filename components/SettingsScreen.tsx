'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useWide } from '@/lib/useWide';
import { ArrowDownUp, ChevronLeft, ChevronRight, CircleHelp, Eraser, History, Lightbulb, Medal, MessageSquare, Mic, MoreHorizontal, RefreshCw, RotateCcw, ShieldCheck, Trash2, type LucideIcon } from 'lucide-react';
import { SETTINGS_PAGES, type SettingsPage } from '@/lib/pageUrl';
import { clearWindow, MARK_LABELS, MARK_BLURBS, resetProgress, todayKey } from '@/lib/progressStore';
import { clearSessions } from '@/lib/sessionStore';
import { clearReports } from '@/lib/gradeReport';
import { exportProgress, importProgress, parseProgressFile } from '@/lib/progressFile';
import { saveFile } from '@/lib/saveFile';
import { myProfile } from '@/lib/myProfile';
import { deleteSyncedCopy, syncState, turnOffSync } from '@/lib/sync';
import { gradeAnswer } from '@/lib/scoring';
import { MARK_STYLE } from './markStyles';
import { Tap } from './Tap';
import { LearningOptions, Sheet, Toggle } from './SettingsSheet';
import { DeleteData } from './DeleteData';
import { Faqs } from './Faqs';
import { FeedbackForm } from './FeedbackForm';
import { loadTips, saveTips } from '@/lib/tips';
import { WordChips } from './WordChips';
import { MicTest } from './MicTest';
import { PrivacyPolicy } from './PrivacyPolicy';
import { SyncPanel } from './SyncPanel';

const TITLES: Record<SettingsPage, string> = {
  options: 'Learning options',
  grading: 'How grading works',
  sync: 'Sync across devices',
  backup: 'Export or import progress',
  mic: 'Microphone test',
  privacy: 'Privacy policy',
  faqs: 'FAQs',
  feedback: 'Give feedback',
  clear: 'Clear window',
  reset: 'Reset progress',
  delete: 'Request data deletion',
};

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
  | { id: SettingsPage; label: string; icon: LucideIcon; danger?: boolean }
  | { page: 'history'; label: string; icon: LucideIcon }
  | { tips: true; label: string; icon: LucideIcon }; // a switch
const GROUPS: [string, Row[]][] = [
  [
    'Learning',
    [
      { id: 'options', label: 'Learning options', icon: MoreHorizontal },
      { id: 'grading', label: 'How grading works', icon: Medal },
      { page: 'history', label: 'Session history', icon: History },
      { id: 'sync', label: 'Sync across devices', icon: RefreshCw },
      { id: 'backup', label: 'Export or import progress', icon: ArrowDownUp },
    ],
  ],
  [
    'Help',
    [
      { id: 'faqs', label: 'FAQs', icon: CircleHelp },
      { id: 'feedback', label: 'Give feedback', icon: MessageSquare },
      { tips: true, label: 'Tips', icon: Lightbulb },
    ],
  ],
  [
    'Other',
    [
      { id: 'mic', label: 'Microphone test', icon: Mic },
      { id: 'privacy', label: 'Privacy policy', icon: ShieldCheck },
    ],
  ],
  ['Danger zone', [
    { id: 'clear', label: 'Clear window', icon: Eraser },
    { id: 'reset', label: 'Reset progress', icon: RotateCcw, danger: true },
    { id: 'delete', label: 'Request data deletion', icon: Trash2, danger: true },
  ]],
];

/**
 * The Settings page: a list of rows. On a phone each opens a sheet; on a wide screen the list is on the left
 * and the row picked shows beside it. Session history opens its own page. `page` is the row picked, kept in
 * app/page.tsx as it sets the address (/#settings-mic).
 */
export function SettingsScreen({
  page,
  onPage,
  onBack,
  onOpenHistory,
}: {
  page: SettingsPage | null;
  onPage: (page: SettingsPage | null) => void;
  onBack: () => void;
  onOpenHistory: () => void;
}) {
  const wide = useWide();
  // On a phone, a sheet opened by a link waits for the page itself, so its step in the back gesture comes after the page's.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const open = ready ? page : null;
  // On a wide screen, the row shown beside the list.
  const side = page ?? 'options';
  const [tips, setTips] = useState(() => !loadTips().off);
  const [armed, setArmed] = useState(false); // Clear window and Reset need a second tap
  // Import: replacing needs a second tap too; `importMsg` says how the last import went.
  const [replaceArmed, setReplaceArmed] = useState(false);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const importMode = useRef<'replace' | 'merge'>('merge');
  const disarm = () => {
    setArmed(false);
    setReplaceArmed(false);
    setImportMsg(null);
  };
  const close = () => {
    onPage(null);
    disarm();
  };
  const pick = (id: SettingsPage) => {
    disarm();
    onPage(id);
  };

  const clear = () => {
    if (!armed) return setArmed(true);
    clearWindow();
    onBack(); // Home shows the empty window
  };
  const reset = () => {
    if (!armed) return setArmed(true);
    void deleteSyncedCopy(); // first, so a sync under way can't bring the progress back
    resetProgress();
    clearSessions();
    clearReports(); // they hold what was said
    onBack(); // Home shows the cleared window
  };

  // What reset clears, and its button. Shown by Reset progress and Request data deletion.
  const resetControl = (
    <>
      <p className="mt-3 text-[15px] text-ink">Deletes everything: your window, your best window, your past answers and your session history. This can&rsquo;t be undone.{syncState() && ' The synced copy is deleted too; your other devices keep their own progress.'}{myProfile()?.username && ' Your username and anything on the leaderboard are deleted.'}</p>
      <button
        onClick={reset}
        className={`mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-[1.5px] border-diff-bad text-base font-medium lg:max-w-[320px] ${
          armed ? 'bg-diff-bad text-white' : 'bg-white text-diff-bad'
        }`}
      >
        {armed ? <><Tap /> again to delete everything</> : 'Reset progress'}
      </button>
    </>
  );

  const chooseFile = (mode: 'replace' | 'merge') => {
    setImportMsg(null);
    if (mode === 'replace' && !replaceArmed) return setReplaceArmed(true);
    setReplaceArmed(false);
    importMode.current = mode;
    fileInput.current?.click();
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = parseProgressFile(await file.text());
      const replace = importMode.current === 'replace';
      const synced = replace && !!syncState();
      if (synced) turnOffSync(); // or the next sync would merge the replaced progress back in
      importProgress(data, importMode.current);
      setImportMsg({
        ok: true,
        text: !replace ? 'The file was merged into your progress.' : `Your progress was replaced with the file.${synced ? ' Sync was turned off on this device, to keep it that way.' : ''}`,
      });
    } catch (e) {
      setImportMsg({ ok: false, text: (e as Error).message });
    }
  };
  const backupButton = 'mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-[1.5px] text-base font-medium lg:max-w-[320px]';

  // What each row shows, in its sheet or beside the list. `shown` is false while it's out of sight.
  const panel = (id: SettingsPage, shown: boolean): ReactNode => {
    switch (id) {
      case 'options':
        return <LearningOptions reload={shown} />;
      case 'grading':
        return (
          <>
            <p className="mt-2 text-[15px] leading-relaxed text-[#444]">
              Your answer is graded on its meaning, not just its words. Fixed rules, not an AI, do the grading, so the same answer always gets the
              same medal. Each answer gets the highest medal it reaches. These examples answer Q1, &ldquo;What is the chief end of man?&rdquo;
            </p>
            <div className="lg:grid lg:grid-cols-2 lg:gap-x-8">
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
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[13px] text-muted">
              Chips: green is correct, red is incorrect, grey is missing.
            </p>
          </>
        );
      case 'sync':
        return <SyncPanel shown={shown} />;
      case 'backup':
        return (
          <>
            <p className="mt-3 text-[15px] text-ink">Save your window and session history to a file, to keep or to move to another device.</p>
            <button
              onClick={() => saveFile(new File([JSON.stringify(exportProgress())], `catechism-progress-${todayKey()}.json`, { type: 'application/json' })).catch(() => {})}
              className={`${backupButton} border-accent bg-accent text-white`}
            >
              Export progress
            </button>
            <p className="mt-5 border-t border-line pt-3 text-[15px] text-ink">
              Import a file: merge keeps the best of both, replace swaps what is on this device for the file.
            </p>
            <button onClick={() => chooseFile('merge')} className={`${backupButton} border-accent bg-white text-accent`}>
              Import and merge
            </button>
            <button
              onClick={() => chooseFile('replace')}
              className={`${backupButton} block border-diff-bad ${replaceArmed ? 'bg-diff-bad text-white' : 'bg-white text-diff-bad'}`}
            >
              {replaceArmed ? <><Tap /> again to replace your progress</> : 'Import and replace'}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = ''; // so the same file can be picked again
              }}
            />
            {importMsg && (
              <p role="status" className={`mt-3 text-[15px] ${importMsg.ok ? 'text-ink' : 'text-diff-bad'}`}>
                {importMsg.text}
              </p>
            )}
          </>
        );
      case 'mic':
        // Only while in sight: it asks for the microphone.
        return shown && <MicTest />;
      case 'privacy':
        return <PrivacyPolicy />;
      case 'faqs':
        return (
          <Faqs
            onLeave={(home) => {
              close();
              if (home) onBack();
            }}
          />
        );
      case 'feedback':
        return <FeedbackForm />;
      case 'clear':
        return (
          <>
            <p className="mt-3 text-[15px] text-ink">Make your window clear again, while keeping all your past history. You can always see your best ever window on your window page.</p>
            <button
              onClick={clear}
              className={`mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-[1.5px] border-accent text-base font-medium lg:max-w-[320px] ${
                armed ? 'bg-accent text-white' : 'bg-white text-accent'
              }`}
            >
              {armed ? <><Tap /> again to clear your window</> : 'Clear window'}
            </button>
          </>
        );
      case 'reset':
        return resetControl;
      case 'delete':
        return <DeleteData reset={resetControl} />;
    }
  };
  // Long ones scroll inside their sheet.
  const scrolls = (id: SettingsPage) => id === 'grading' || id === 'privacy' || id === 'faqs' || id === 'delete';

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-x-16">
      <div className="lg:sticky lg:top-10">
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
              const on = wide && 'id' in row && row.id === side;
              const className = `press-tint flex w-full cursor-pointer items-center gap-3 border-b border-line py-[13px] text-left text-base no-underline lg:rounded-lg lg:border-b-0 lg:px-3 lg:py-2.5 ${
                danger ? 'text-diff-bad' : 'text-ink'
              } ${on ? 'bg-accent/10 font-semibold' : 'bg-transparent'}`;
              const inner = (
                <>
                  <Icon size={20} strokeWidth={2.25} className={`w-[22px] ${danger ? '' : 'text-accent'}`} aria-hidden />
                  {label}
                  <ChevronRight size={18} strokeWidth={2.25} className={`ml-auto text-accent ${'id' in row ? 'lg:hidden' : ''}`} aria-hidden />
                </>
              );
              if ('tips' in row)
                return (
                  <div key="tips" className="flex items-center gap-3 border-b border-line text-base text-ink lg:border-b-0 lg:px-3">
                    <Icon size={20} strokeWidth={2.25} className="w-[22px] flex-none text-accent" aria-hidden />
                    <Toggle
                      label={label}
                      on={tips}
                      onChange={(on) => {
                        setTips(on);
                        saveTips({ off: !on });
                      }}
                      last
                    />
                  </div>
                );
              return 'page' in row ? (
                <button key={row.page} data-tip={row.page} onClick={onOpenHistory} className={className}>
                  {inner}
                </button>
              ) : (
                <button key={row.id} data-tip={row.id} onClick={() => pick(row.id)} aria-current={on || undefined} className={className}>
                  {inner}
                </button>
              );
            })}
          </section>
        ))}
      </div>

      {/* On a wide screen: the row picked, beside the list. */}
      {wide && (
        <section aria-label={TITLES[side]} className="max-w-[720px] pt-1">
          <h2 className="mb-1 text-2xl font-semibold text-ink">{TITLES[side]}</h2>
          {panel(side, true)}
        </section>
      )}

      {/* On a phone: a sheet for each row, placed against the screen, not the page, which may be scrolled. */}
      {!wide && (
        <div className={`fixed inset-0 mx-auto max-w-[420px] ${open ? '' : 'pointer-events-none'}`}>
          {SETTINGS_PAGES.map((id) => (
            <Sheet key={id} open={open === id} onClose={close} title={TITLES[id]}>
              {scrolls(id) ? <div className="-mx-[22px] max-h-[70dvh] overflow-y-auto overscroll-contain px-[22px]">{panel(id, open === id)}</div> : panel(id, open === id)}
            </Sheet>
          ))}
        </div>
      )}
    </div>
  );
}
