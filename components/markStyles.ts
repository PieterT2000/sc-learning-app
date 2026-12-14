import type { Mark } from '@/lib/progressStore';

/**
 * The one place the mark colours are used: red (not yet), orange (Easy),
 * yellow (Medium), green (Hard). Full class strings (not built dynamically) so
 * Tailwind's content scanner keeps them.
 */
export const MARK_STYLE: Record<Mark, { fill: string; tile: string; text: string }> = {
  new: { fill: 'bg-[#e4e1da]', tile: 'bg-[#efede8] text-[#a8a59e]', text: 'text-muted' },
  none: { fill: 'bg-level-none', tile: 'bg-level-none text-white', text: 'text-level-none' },
  easy: { fill: 'bg-level-easy', tile: 'bg-level-easy text-white', text: 'text-[#b35600]' },
  medium: { fill: 'bg-level-medium', tile: 'bg-level-medium text-ink', text: 'text-[#8a6d00]' },
  hard: { fill: 'bg-level-hard', tile: 'bg-level-hard text-white', text: 'text-level-hard' },
};

/** Order used for legends and counts: strongest first. */
export const MARK_ORDER: readonly Mark[] = ['hard', 'medium', 'easy', 'none', 'new'];
