'use client';

import { useEffect, useState } from 'react';
import { loadSettings, saveSettings, type Settings } from '@/lib/progressStore';
import { FEEDBACK_LEVELS } from '@/lib/feedbackLevels';
import { LISTEN_WAITS } from '@/lib/handsFreeConfig';
import { X } from 'lucide-react';

const group = 'mt-3.5 text-[11px] uppercase tracking-[1.2px] text-muted';
const row = 'flex w-full items-center justify-between border-b border-[#ececec] py-2.5 text-[15px]';

function Toggle({ label, on, onChange, last }: { label: string; on: boolean; onChange: (on: boolean) => void; last?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`${row} cursor-pointer bg-transparent text-left text-ink ${last ? 'border-b-0' : ''}`}
    >
      <span>{label}</span>
      <span className={`relative h-7 w-[46px] flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line'}`}>
        <span
          className={`absolute left-[3px] top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[18px]' : ''}`}
        />
      </span>
    </button>
  );
}

function Radios<T extends string>({
  name,
  options,
  value,
  onChange,
  last,
}: {
  name: string;
  options: ReadonlyArray<{ id: T; label: string; blurb: string }>;
  value: T;
  onChange: (v: T) => void;
  last?: boolean;
}) {
  return (
    <div role="radiogroup" className={`${row} ${last ? 'border-b-0' : ''}`}>
      {options.map((o) => (
        <label key={o.id} title={o.blurb} className="flex cursor-pointer items-center gap-[7px]">
          <input
            type="radio"
            name={name}
            checked={o.id === value}
            onChange={() => onChange(o.id)}
            aria-label={o.blurb}
            className="peer sr-only"
          />
          <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full border-[1.5px] border-line peer-checked:border-accent peer-checked:[&>span]:scale-100 peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
            <span className="h-2.5 w-2.5 scale-0 rounded-full bg-accent transition-transform" />
          </span>
          {o.label}
        </label>
      ))}
    </div>
  );
}

/**
 * The session's Options sheet (learning options), rising from the bottom over a blurred view of the
 * session. Each change is saved straight away; the session reads the settings
 * again at the start of each question.
 */
export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [s, setS] = useState<Settings>(loadSettings);

  useEffect(() => {
    if (open) setS(loadSettings());
  }, [open]);

  const set = (patch: Partial<Settings>) => setS(saveSettings(patch));

  return (
    <>
      <div
        onClick={onClose}
        className={`absolute inset-0 z-20 bg-page/40 backdrop-blur-[10px] transition-opacity duration-200 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-label="Options"
        className={`absolute inset-x-2.5 bottom-2.5 z-30 rounded-[26px] border border-line bg-page px-[22px] pb-5 pt-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.14)] transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(.2,.8,.2,1)] ${
          open ? 'opacity-100' : 'invisible translate-y-6 scale-[.98] opacity-0'
        }`}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-line" />
        <div className="mb-0.5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">Options</h2>
          <button
            onClick={onClose}
            aria-label="Close options"
            className="h-[30px] w-[30px] cursor-pointer rounded-full border border-line bg-white flex items-center justify-center text-muted"
          >
            <X size={16} strokeWidth={1.75} aria-hidden />
          </button>
        </div>

        <div className={group}>Feedback</div>
        <Radios
          name="feedback"
          options={FEEDBACK_LEVELS}
          value={s.feedbackLevel}
          onChange={(feedbackLevel) => set({ feedbackLevel })}
        />
        <Toggle label="Read answer back" on={s.readAnswer} onChange={(readAnswer) => set({ readAnswer })} last />

        <div className={group}>Answering</div>
        <Toggle label="Hands-free" on={s.handsFree} onChange={(handsFree) => set({ handsFree })} />
        <Toggle
          label="Edit text before submitting"
          on={s.answerStyle === 'review'}
          onChange={(on) => set({ answerStyle: on ? 'review' : 'hands-free' })}
          last
        />

        <div className={group}>Listening time</div>
        <Radios
          name="listen-wait"
          options={LISTEN_WAITS}
          value={s.listenWait}
          onChange={(listenWait) => set({ listenWait })}
          last
        />

        <p className="mt-3 text-center text-[13px] text-muted">
          Settings will take effect from the next question.
        </p>
      </div>
    </>
  );
}
