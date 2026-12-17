'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, MoreHorizontal, RotateCcw, type LucideIcon } from 'lucide-react';
import { resetProgress } from '@/lib/progressStore';
import { Sheet, SettingsSheet } from './SettingsSheet';

type Open = 'options' | 'reset' | null;

// Groups of rows, as in design/home/home-v2.html.
const GROUPS: [string, { id: Exclude<Open, null>; label: string; icon: LucideIcon; danger?: boolean }[]][] = [
  ['Learning', [{ id: 'options', label: 'Learning options', icon: MoreHorizontal }]],
  ['Danger zone', [{ id: 'reset', label: 'Reset progress', icon: RotateCcw, danger: true }]],
];

/** The Settings page: a list of rows, each opening a sheet. */
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [open, setOpen] = useState<Open>(null);
  const [armed, setArmed] = useState(false); // Reset needs a second tap
  const close = () => {
    setOpen(null);
    setArmed(false);
  };

  const reset = () => {
    if (!armed) return setArmed(true);
    resetProgress();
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
          {rows.map(({ id, label, icon: Icon, danger }) => (
            <button
              key={id}
              onClick={() => setOpen(id)}
              className={`press-tint flex w-full cursor-pointer items-center gap-3 border-b border-line bg-transparent py-[13px] text-left text-base ${
                danger ? 'text-diff-bad' : 'text-ink'
              }`}
            >
              <Icon size={20} strokeWidth={2.25} className={`w-[22px] ${danger ? '' : 'text-accent'}`} aria-hidden />
              {label}
              <ChevronRight size={18} strokeWidth={2.25} className="ml-auto text-accent" aria-hidden />
            </button>
          ))}
        </section>
      ))}

      <p className="mt-8 text-[12px] leading-relaxed text-muted">
        Inside the window:{' '}
        <a className="underline" href="https://commons.wikimedia.org/wiki/File:Interior,_St_Albans_Cathedral_17.jpg" target="_blank" rel="noreferrer">
          Interior, St Albans Cathedral
        </a>{' '}
        by HJ Mitchell,{' '}
        <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
          CC BY 4.0
        </a>
        , blurred and recoloured.
      </p>

      {/* The sheets are placed against the screen, not the page, which may be scrolled. */}
      <div className={`fixed inset-0 mx-auto max-w-[420px] ${open ? '' : 'pointer-events-none'}`}>
        <SettingsSheet open={open === 'options'} onClose={close} title="Learning options" />

        <Sheet open={open === 'reset'} onClose={close} title="Reset progress">
          <p className="mt-3 text-[15px] text-ink">Clears every pane of your window.</p>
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
