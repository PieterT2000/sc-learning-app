import { catechism, type CatechismId } from './catechism';
import { getAllQuestions } from './progressStore';

/**
 * Each page's address, after the #. lib/useBackLayer.ts puts it in the address bar as the page opens.
 * A question is q1, and its answer history q1-history; session history is history. Home has none.
 * The Larger Catechism's start with larger- (larger-q1), so a link opens the catechism it was copied from.
 */
export const VIEW_URL = {
  home: undefined,
  progress: 'window',
  picker: 'categories',
  catechism: 'catechism',
  settings: 'settings',
  session: 'session',
  summary: 'review',
} as const;

const LARGER = 'larger-';

/** A page's address in the catechism on show. */
export const pageAddress = (page: string) => (catechism === 'larger' ? LARGER + page : page);

/** The catechism an address is for. */
export const catechismInUrl = (hash: string): CatechismId => (hash.toLowerCase().startsWith(`#${LARGER}`) ? 'larger' : 'shorter');

export type LinkedPage =
  | { kind: 'view'; view: 'progress' | 'picker' | 'catechism' | 'settings' }
  | { kind: 'question'; id: number }
  | { kind: 'details'; id: number }
  | { kind: 'history' };

/** The page an address opens. A session and its review can't be opened from one, as they need answers that aren't kept. */
export function pageInUrl(hash: string): LinkedPage | null {
  const which = catechismInUrl(hash);
  const name = hash.slice(which === 'larger' ? 1 + LARGER.length : 1).toLowerCase();
  if (name === 'history') return { kind: 'history' };
  for (const view of ['progress', 'picker', 'catechism', 'settings'] as const) if (VIEW_URL[view] === name) return { kind: 'view', view };
  const q = /^q(\d+)(-history)?$/.exec(name);
  const id = Number(q?.[1]);
  if (!getAllQuestions(which).some((x) => x.id === id)) return null;
  return q![2] ? { kind: 'details', id } : { kind: 'question', id };
}
