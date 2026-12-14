import type { Mark } from '@/lib/progressStore';

/**
 * The one place the mark colours are used: light grey (not tried), dark grey
 * (no grade), bronze, silver and gold. Full class strings (not built dynamically) so
 * Tailwind's content scanner keeps them.
 */
export const MARK_STYLE: Record<Mark, { fill: string; tile: string; text: string }> = {
  new: { fill: 'bg-[#e4e1da]', tile: 'bg-[#efede8] text-[#a8a59e]', text: 'text-muted' },
  none: { fill: 'bg-level-none', tile: 'bg-level-none text-white', text: 'text-level-none' },
  bronze: { fill: 'bg-level-bronze', tile: 'bg-level-bronze text-white', text: 'text-[#8a4a20]' },
  silver: { fill: 'bg-level-silver', tile: 'bg-level-silver text-ink', text: 'text-[#56708a]' },
  gold: { fill: 'bg-level-gold', tile: 'bg-level-gold text-ink', text: 'text-[#8a6900]' },
};

/** Order used for legends and counts: strongest first. */
export const MARK_ORDER: readonly Mark[] = ['gold', 'silver', 'bronze', 'none', 'new'];
