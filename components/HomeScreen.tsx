'use client';

import { useEffect, useState } from 'react';
import { loadProgress, type ProgressState } from '@/lib/progressStore';
import { RoseWindow } from './RoseWindow';

const link = 'cursor-pointer border-0 bg-transparent p-0 text-lg text-muted';

/** The title, the window, the links and Start (design/home/home-v2.html). */
export function HomeScreen({
  onStart,
  onOpenWindow,
  onOpenCategories,
  onOpenSettings,
}: {
  onStart: () => void;
  onOpenWindow: () => void;
  onOpenCategories: () => void;
  onOpenSettings: () => void;
}) {
  const [progress, setProgress] = useState<ProgressState | null>(null);

  // localStorage is client-only; read after mount to avoid an SSR mismatch.
  useEffect(() => {
    setProgress(loadProgress());
  }, []);

  return (
    <div className="flex min-h-[calc(100vh-5rem)] flex-col items-center">
      <h1 className="mb-[18px] mt-10 text-[38px] font-medium tracking-[0.5px] text-ink">Catechesis</h1>

      <div className="h-[300px] w-[300px]">
        {progress && <RoseWindow progress={progress} size={300} onOpen={onOpenWindow} />}
      </div>

      <nav className="mt-[46px] flex flex-col items-center gap-[22px]">
        <button onClick={onOpenCategories} className={link}>
          Categories
        </button>
        <button onClick={onOpenSettings} className={link}>
          Settings
        </button>
      </nav>

      <div className="mt-auto w-full pt-8">
        <button
          onClick={onStart}
          className="h-14 w-full cursor-pointer rounded-full border-[1.5px] border-accent bg-transparent text-lg font-medium text-accent"
        >
          Start
        </button>
      </div>
    </div>
  );
}
