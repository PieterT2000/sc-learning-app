import type { MasteryStatus } from '@/lib/progressStore';

/**
 * Colours for the four mastery states, shared by Home, Progress and the
 * session summary. Full class strings (not built dynamically) so Tailwind's
 * content scanner keeps them.
 */
export const STATUS_STYLE: Record<
  MasteryStatus,
  { tile: string; bar: string; dot: string; pill: string }
> = {
  new: {
    tile: 'bg-[#efede8] text-[#a8a59e]',
    bar: 'bg-[#e4e1da]',
    dot: 'bg-[#d9d5cc]',
    pill: 'bg-[#efede8] text-muted',
  },
  learning: {
    tile: 'bg-band-mid/20 text-band-mid',
    bar: 'bg-band-mid/60',
    dot: 'bg-band-mid/60',
    pill: 'bg-band-mid/15 text-band-mid',
  },
  familiar: {
    tile: 'bg-band-good/30 text-[#2b7a6d]',
    bar: 'bg-band-good/50',
    dot: 'bg-band-good/50',
    pill: 'bg-band-good/20 text-[#2b7a6d]',
  },
  mastered: {
    tile: 'bg-band-good text-white',
    bar: 'bg-band-good',
    dot: 'bg-band-good',
    pill: 'bg-band-good text-white',
  },
};

/** Order used for stacked bars and legends: strongest first. */
export const STATUS_ORDER: readonly MasteryStatus[] = ['mastered', 'familiar', 'learning', 'new'];
