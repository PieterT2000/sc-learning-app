'use client';

import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { loadProgress, type ProgressState } from '@/lib/progressStore';
import { RoseWindow } from './RoseWindow';

const button =
  'inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-accent text-lg font-medium text-white';

/** The title, the window, Jump in, Practise Category, Catechism and Settings. */
export function HomeScreen({
  onStart,
  onOpenWindow,
  onOpenCategories,
  onOpenCatechism,
  onOpenSettings,
}: {
  onStart: () => void;
  onOpenWindow: () => void;
  onOpenCategories: () => void;
  onOpenCatechism: () => void;
  onOpenSettings: () => void;
}) {
  const [progress, setProgress] = useState<ProgressState | null>(null);

  // localStorage is client-only; read after mount to avoid an SSR mismatch.
  useEffect(() => {
    setProgress(loadProgress());
  }, []);

  return (
    <div className="flex flex-col items-center">
      <h1 className="mb-[18px] text-[38px] font-medium tracking-[0.5px] text-ink">Catechesis</h1>

      <div className="home-window">
        {progress && <RoseWindow progress={progress} size="100%" onOpen={onOpenWindow} />}
      </div>

      <p className="mb-6 mt-3 text-sm text-muted">Tap the window to view your progress</p>

      <div className="flex w-full flex-col gap-3">
        <button onClick={onStart} className={button}>
          Jump in <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
        </button>
        <button onClick={onOpenCategories} className={button}>
          Practise Category <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
        </button>
      </div>

      <nav className="mt-6 flex flex-col items-center gap-[18px]">
        <button onClick={onOpenCatechism} className="cursor-pointer border-0 bg-transparent p-0 text-lg text-muted">
          Catechism
        </button>
        <button onClick={onOpenSettings} className="cursor-pointer border-0 bg-transparent p-0 text-lg text-muted">
          Settings
        </button>
      </nav>
    </div>
  );
}
