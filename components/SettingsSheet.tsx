'use client';

import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadSettings, saveSettings, type AnswerStyle, type Settings } from '@/lib/progressStore';
import { useBackLayer } from '@/lib/useBackLayer';
import { FEEDBACK_LEVELS, HEARD_LEVELS } from '@/lib/feedbackLevels';
import {
  FOREVER_STEP,
  NEVER_STEP,
  listenWaitFromStep,
  listenWaitStep,
  nextWaitFromStep,
  nextWaitStep,
  secondsLabel,
  waitLabel,
} from '@/lib/handsFreeConfig';
import { X } from 'lucide-react';
import { Tap } from './Tap';

const group = 'mt-3.5 text-[11px] uppercase tracking-[1.2px] text-muted';
const subgroup = 'mt-2 text-[13px] text-muted';
const row = 'flex w-full items-center justify-between border-b border-[#ececec] py-2.5 text-[15px]';

const ANSWER_STYLES: ReadonlyArray<{ id: AnswerStyle; label: string }> = [
  { id: 'hands-free', label: 'Speak' },
  { id: 'review', label: 'Speak and edit' },
  { id: 'type', label: 'Type' },
];

export function Toggle({ label, on, onChange, last, tip }: { label: string; on: boolean; onChange: (on: boolean) => void; last?: boolean; /** Its name for the pop-ups. */ tip?: string }) {
  return (
    <button
      data-tip={tip}
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`${row} press-tint group cursor-pointer bg-transparent text-left text-ink ${last ? 'border-b-0' : ''}`}
    >
      <span>{label}</span>
      <span className={`relative h-7 w-[46px] flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line'}`}>
        <span
          // The knob stretches while pressed, keeping to its side of the track.
          className={`absolute left-[3px] top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-[transform,width] group-active:w-[28px] ${on ? 'translate-x-[18px] group-active:translate-x-[12px]' : ''}`}
        />
      </span>
    </button>
  );
}

function Radios<T extends string>({
  name,
  labelledBy,
  options,
  value,
  onChange,
  last,
  tip,
}: {
  /** Its name for the pop-ups. */
  tip?: string;
  name: string;
  /** id of the heading that names the group */
  labelledBy: string;
  options: ReadonlyArray<{ id: T; label: string; blurb?: string }>;
  value: T;
  onChange: (v: T) => void;
  last?: boolean;
}) {
  return (
    <div role="radiogroup" data-tip={tip} aria-labelledby={labelledBy} className={`${row} lg:justify-start lg:gap-10 ${last ? 'border-b-0' : ''}`}>
      {options.map((o) => (
        <label key={o.id} title={o.blurb} className="flex cursor-pointer items-center gap-[7px] transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100">
          <input
            type="radio"
            name={name}
            checked={o.id === value}
            onChange={() => onChange(o.id)}
            className="peer sr-only"
          />
          <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full border-[1.5px] border-line peer-checked:border-accent peer-checked:[&>span]:scale-100 peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
            <span className="h-2.5 w-2.5 scale-0 rounded-full bg-accent transition-transform" />
          </span>
          {o.label}
          {o.blurb && <span className="sr-only">, {o.blurb}</span>}
        </label>
      ))}
    </div>
  );
}

/**
 * A sheet rising from the bottom over a blurred view of the page behind. It behaves as a dialog:
 * focus moves in on open, Escape closes (lib/useBackLayer.ts), focus goes back on close. Needs a positioned parent.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  scrim = 'bg-page/40',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** What dims the screen behind: darker over the black full-screen window, so the phone's bars stay black. */
  scrim?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useBackLayer(open, onClose); // Escape too
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    // After the sheet has become visible: a hidden element can't take focus.
    const timer = setTimeout(() => closeRef.current?.focus(), 50);
    return () => {
      clearTimeout(timer);
      opener?.focus();
    };
  }, [open]);

  return (
    <>
      {/* Fixed, so on a wide screen it blurs the whole screen, not only the page's column. */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-20 ${scrim} backdrop-blur-[10px] transition-opacity duration-200 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-modal={open}
        aria-label={title}
        // On a wide screen, a dialog in the middle of the screen instead of a sheet at the bottom.
        className={`absolute inset-x-2.5 bottom-[calc(0.625rem+env(safe-area-inset-bottom))] z-30 mx-auto max-h-[calc(100dvh-4rem)] max-w-[560px] overflow-y-auto overscroll-contain lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-[460px] lg:-translate-x-1/2 lg:-translate-y-1/2 rounded-[26px] border border-line bg-page px-[22px] pb-5 pt-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.14)] transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(.2,.8,.2,1)] ${
          open ? 'opacity-100' : 'invisible translate-y-6 scale-[.98] opacity-0'
        }`}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-line lg:invisible" />
        <div className="mb-0.5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label={`Close ${title.toLowerCase()}`}
            className="press-icon -mr-[7px] flex h-11 w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-accent"
          >
            <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-line bg-white">
              <X size={16} strokeWidth={2.25} aria-hidden />
            </span>
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

/** The learning options themselves. Each change is saved straight away; a session reads them again at the start of each question. */
export function LearningOptions({
  reload,
  onAll,
}: {
  /** Read the saved settings again when this changes. */
  reload?: unknown;
  /** Given to show only Feedback, with an "All options" button that calls this. */
  onAll?: () => void;
}) {
  const [s, setS] = useState<Settings>(loadSettings);
  const brief = !!onAll;

  // "All options" goes as it is tapped, so the keyboard's place moves to what it brought up.
  const answeringRef = useRef<HTMLDivElement>(null);
  const wasBrief = useRef(brief);
  useEffect(() => {
    if (wasBrief.current && !brief) answeringRef.current?.focus({ preventScroll: true });
    wasBrief.current = brief;
  }, [brief]);

  useEffect(() => {
    setS(loadSettings());
  }, [reload]);

  const set = (patch: Partial<Settings>) => setS(saveSettings(patch));
  const blurb = (levels: typeof FEEDBACK_LEVELS, id: string) => (
    <p className="border-b border-[#ececec] pb-2.5 text-sm text-muted">{levels.find((f) => f.id === id)?.blurb}</p>
  );

  return (
    <>
      <div id="opt-feedback" className={group}>Feedback</div>
      {s.separateFeedback && <div id="opt-visual" className={subgroup}>Visual</div>}
      <Radios
        name="feedback"
        tip="opt-feedback"
        labelledBy={s.separateFeedback ? 'opt-feedback opt-visual' : 'opt-feedback'}
        options={FEEDBACK_LEVELS}
        value={s.feedbackLevel}
        onChange={(feedbackLevel) => set({ feedbackLevel })}
        last
      />
      {blurb(FEEDBACK_LEVELS, s.feedbackLevel)}
      {s.separateFeedback && (
        <>
          <div id="opt-heard" className={subgroup}>Auditory</div>
          <Radios
            name="heard"
            labelledBy="opt-feedback opt-heard"
            options={HEARD_LEVELS}
            value={s.heardLevel}
            onChange={(heardLevel) => set({ heardLevel })}
            last
          />
          {blurb(HEARD_LEVELS, s.heardLevel)}
        </>
      )}
      <Toggle
        label="Separate visual and auditory feedback"
        tip="opt-separate"
        on={s.separateFeedback}
        // Turned on, the heard choice starts as a copy of the one level.
        onChange={(separateFeedback) => set(separateFeedback ? { separateFeedback, heardLevel: s.feedbackLevel } : { separateFeedback })}
        last
      />

      <div className="flex items-center justify-between">
        <label htmlFor="opt-next" className={group}>Feedback review time</label>
        <span className="mt-3.5 text-[15px] text-ink">{waitLabel(s.nextWait)}</span>
      </div>
      <input
        id="opt-next"
        data-tip="opt-next"
        type="range"
        min={0}
        max={NEVER_STEP}
        step={1}
        value={nextWaitStep(s.nextWait)}
        aria-valuetext={s.nextWait === 'never' ? 'Never, tap Next' : s.nextWait === '0' ? 'Don’t wait' : secondsLabel(s.nextWait)}
        aria-describedby="opt-next-text"
        onChange={(e) => set({ nextWait: nextWaitFromStep(Number(e.target.value)) })}
        className="mt-2.5 w-full cursor-pointer accent-accent"
      />
      <p id="opt-next-text" className="mb-2.5 text-center text-sm italic text-muted">
        {s.nextWait === 'never' ? (
          <>Never: <Tap lower /> Next</>
        ) : s.nextWait === '0' ? (
          'Don’t wait'
        ) : (
          `Move next after ${secondsLabel(s.nextWait)}`
        )}
      </p>

      {brief ? (
        <button
          type="button"
          data-tip="all-options"
          onClick={onAll}
          className="press-tint mt-1 w-full cursor-pointer rounded-xl border-0 bg-transparent py-3 text-sm font-semibold text-accent"
        >
          All options
        </button>
      ) : (
        <>
          <div ref={answeringRef} tabIndex={-1} id="opt-answering" className={`${group} outline-none`}>Answering</div>
          <Radios
            name="answer"
            tip="opt-answering"
            labelledBy="opt-answering"
            options={ANSWER_STYLES}
            value={s.answerStyle}
            onChange={(answerStyle) => set({ answerStyle })}
            last
          />

          <div className="flex items-center justify-between">
            <label htmlFor="opt-listen" className={group}>Listening time</label>
            <span className="mt-3.5 text-[15px] text-ink">{waitLabel(s.listenWait)}</span>
          </div>
          <input
            id="opt-listen"
            data-tip="opt-listen"
            type="range"
            min={1}
            max={FOREVER_STEP}
            step={1}
            value={listenWaitStep(s.listenWait)}
            aria-valuetext={s.listenWait === 'forever' ? 'No limit' : secondsLabel(s.listenWait)}
            onChange={(e) => set({ listenWait: listenWaitFromStep(Number(e.target.value)) })}
            className="my-2.5 w-full cursor-pointer accent-accent"
          />

          <p className="mt-3 text-center text-[13px] text-muted">
            Settings will take effect from the next question.
          </p>
        </>
      )}
    </>
  );
}

/** The session's Options sheet: the feedback options, and the rest of the learning options under "All options". */
export const SettingsSheet = memo(function SettingsSheet({
  open,
  onClose,
  title = 'Options',
}: {
  open: boolean;
  onClose: () => void;
  /** "Learning options" when opened from the Settings page. */
  title?: string;
}) {
  // Opens brief each time.
  const [all, setAll] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setAll(false);
  }
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <LearningOptions reload={open} onAll={all ? undefined : () => setAll(true)} />
    </Sheet>
  );
});
