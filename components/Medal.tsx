import type { Mark } from '@/lib/progressStore';

const MEDAL_NAMES: Record<Mark, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: 'No grade', new: 'Not tried' };

export function Medal({ level, size, up }: { level: Mark; size: number; up?: boolean }) {
  return (
    <span role="img" aria-label={MEDAL_NAMES[level] + (up ? ', improved' : '')} className="relative inline-flex flex-none">
      <span
        className={`medal-${level === 'new' ? 'none' : level} inline-block rounded-full`}
        style={{ width: size, height: size }}
      />
      {up && (
        <span className="absolute -right-1.5 -top-1 flex h-[17px] w-[17px] items-center justify-center rounded-full bg-accent text-[11px] font-bold text-white shadow-[0_0_0_2px_#f8f7f4]">
          ↑
        </span>
      )}
    </span>
  );
}
