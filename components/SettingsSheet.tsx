'use client';

import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadSettings, saveSettings, type AnswerStyle, type Settings } from '@/lib/progressStore';
import { useBackLayer } from '@/lib/useBackLayer';
import {
  FOREVER_STEP,
  NEVER_STEP,
  listenWaitFromStep,
  listenWaitStep,
  nextWaitFromStep,
  nextWaitStep,
  secondsLabel,
} from '@/lib/handsFreeConfig';
import { isAppleMobile } from '@/lib/audioFormat';
import { Check, X } from 'lucide-react';
import { Tap } from './Tap';

const card = 'mt-3 rounded-2xl border border-line bg-white px-3.5 pb-1 pt-3';
const cardTitle = 'text-base font-semibold text-ink';
const subTitle = 'text-[11px] uppercase tracking-[1.2px] text-muted';
const row = 'flex w-full items-center justify-between gap-3 border-b border-[#ececec] py-2.5 text-[15px] last:border-b-0';

const ANSWER_STYLES: ReadonlyArray<{ id: AnswerStyle; label: string }> = [
  { id: 'hands-free', label: 'Speak' },
  { id: 'review', label: 'Speak and edit' },
  { id: 'type', label: 'Type' },
];

function Label({ label, note }: { label: string; note?: ReactNode }) {
  return (
    <span>
      {label}
      {note && <span className="block text-xs text-muted">{note}</span>}
    </span>
  );
}

function Toggle({ label, note, on, onChange }: { label: string; note?: ReactNode; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`${row} press-tint group cursor-pointer bg-transparent text-left text-ink`}
    >
      <Label label={label} note={note} />
      <span className={`relative h-7 w-[46px] flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line'}`}>
        <span
          // The knob stretches while pressed, keeping to its side of the track.
          className={`absolute left-[3px] top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-[transform,width] group-active:w-[28px] ${on ? 'translate-x-[18px] group-active:translate-x-[12px]' : ''}`}
        />
      </span>
    </button>
  );
}

/** A card that is on or off by itself, for options that sit side by side. */
function Choice({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-[1.5px] px-1 py-2.5 text-[13px] ${
        on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-white text-muted'
      } ${disabled ? 'cursor-default opacity-40' : 'press-tint cursor-pointer'}`}
    >
      <span className={`flex h-4 w-4 flex-none items-center justify-center rounded border-[1.5px] ${on ? 'border-accent bg-accent text-white' : 'border-line'}`}>
        {on && <Check size={12} strokeWidth={3} aria-hidden />}
      </span>
      {label}
    </button>
  );
}

/** One choice of a few, side by side in one bar. */
function Segmented<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
}: {
  name: string;
  label: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-2.5 flex overflow-hidden rounded-xl border border-line bg-white">
      {options.map((o) => (
        <label key={o.id} className="flex flex-1 cursor-pointer border-l border-line first:border-l-0">
          <input type="radio" name={name} checked={o.id === value} onChange={() => onChange(o.id)} className="peer sr-only" />
          <span className="flex flex-1 items-center justify-center px-1.5 py-2.5 text-center text-sm leading-tight text-ink peer-checked:bg-accent peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-accent">
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}

/** A labelled slider with its value written out beside the label. */
function Slider({
  id,
  label,
  text,
  min,
  max,
  value,
  onChange,
}: {
  id: string;
  label: string;
  text: ReactNode;
  min: number;
  max: number;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="border-b border-[#ececec] py-2.5 last:border-b-0">
      <label htmlFor={id} className="block text-[15px] text-ink">{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-describedby={`${id}-value`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2.5 w-full cursor-pointer accent-accent"
      />
      <output id={`${id}-value`} htmlFor={id} className="block text-center text-sm text-muted">{text}</output>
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
  const answeringRef = useRef<HTMLElement>(null);
  const wasBrief = useRef(brief);
  useEffect(() => {
    if (wasBrief.current && !brief) answeringRef.current?.focus({ preventScroll: true });
    wasBrief.current = brief;
  }, [brief]);

  useEffect(() => {
    setS(loadSettings());
  }, [reload]);

  const set = (patch: Partial<Settings>) => setS(saveSettings(patch));
  const speaking = s.answerStyle !== 'type';

  return (
    <>
      <section className={card} aria-labelledby="opt-feedback">
        <h3 id="opt-feedback" className={cardTitle}>Feedback</h3>
        <div role="group" aria-labelledby="opt-screen">
          <h4 id="opt-screen" className={`${subTitle} mt-1.5 py-1.5`}>On screen</h4>
          <div className="flex gap-2">
            <Choice label="Graded answer" on={s.showMarked} onChange={(showMarked) => set({ showMarked })} />
            <Choice label="Correct answer" on={s.showCorrect} onChange={(showCorrect) => set({ showCorrect })} />
          </div>
        </div>
        <div role="group" aria-labelledby="opt-loud" className="pb-2.5 pt-1.5">
          <div className="flex items-center justify-between gap-2">
            <h4 id="opt-loud" className={subTitle}>Out loud</h4>
            <label className="flex cursor-pointer items-center gap-1.5 py-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={s.readScreen}
                onChange={(e) => set({ readScreen: e.target.checked })}
                className="h-4 w-4 flex-none cursor-pointer accent-accent"
              />
              Read what is shown on screen
            </label>
          </div>
          <div className="flex gap-2">
            <Choice label="How to improve" on={s.sayTip} disabled={s.readScreen} onChange={(sayTip) => set({ sayTip })} />
            <Choice label="Correct answer" on={s.sayCorrect} disabled={s.readScreen} onChange={(sayCorrect) => set({ sayCorrect })} />
          </div>
        </div>
      </section>

      {brief ? (
        <button
          type="button"
          onClick={onAll}
          className="press-tint mt-1 w-full cursor-pointer rounded-xl border-0 bg-transparent py-3 text-sm font-semibold text-accent"
        >
          All options
        </button>
      ) : (
        <>
          <section ref={answeringRef} tabIndex={-1} className={`${card} outline-none`} aria-labelledby="opt-answering">
            <h3 id="opt-answering" className={cardTitle}>Answering</h3>
            <Segmented
              name="answer"
              label="Answering"
              options={ANSWER_STYLES}
              value={s.answerStyle}
              onChange={(answerStyle) => set({ answerStyle })}
            />
            {s.answerStyle === 'hands-free' && (
              <Slider
                id="opt-listen"
                label="Say your answer, it is graded after a silence of"
                text={s.listenWait === 'forever' ? <>Never: <Tap lower /> Submit</> : secondsLabel(s.listenWait)}
                min={1}
                max={FOREVER_STEP}
                value={listenWaitStep(s.listenWait)}
                onChange={(n) => set({ listenWait: listenWaitFromStep(n) })}
              />
            )}
            {s.answerStyle === 'review' && <p className="py-2.5 text-[15px] text-ink">Say your answer then edit the text</p>}
            {s.answerStyle === 'type' && (
              <p className="py-2.5 text-[15px] text-ink">
                Type your answer and <Tap lower /> to submit
              </p>
            )}
          </section>

          <div className="mt-3 px-3.5">
            <Toggle label="Read question aloud" on={s.readQuestion} onChange={(readQuestion) => set({ readQuestion })} />
            <Slider
              id="opt-next"
              label="Move on to the next question after feedback"
              text={
                s.nextWait === 'never' ? (
                  <>Never: <Tap lower /> Next</>
                ) : s.nextWait === '0' ? (
                  'Don’t wait'
                ) : (
                  secondsLabel(s.nextWait)
                )
              }
              min={0}
              max={NEVER_STEP}
              value={nextWaitStep(s.nextWait)}
              onChange={(n) => set({ nextWait: nextWaitFromStep(n) })}
            />
            {/* Nothing to say when answers are typed, and they don't work on an iPhone (HandsFreeMode.tsx). */}
            {speaking && !isAppleMobile() && (
              <Toggle
                label="Voice commands"
                note="Say “Submit”, “Skip”, “Restart” or “End session”"
                on={s.voiceCommands}
                onChange={(voiceCommands) => set({ voiceCommands })}
              />
            )}
          </div>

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
