import { getAllQuestions } from './progressStore';

/**
 * Each page's address, after the #. lib/useBackLayer.ts puts it in the address bar as the page opens.
 * A question is q1, and its answer history q1-history; session history is history. Home has none.
 * Each page in Settings adds its name: settings-mic.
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

/** The pages in Settings, by the name in their address. */
export const SETTINGS_PAGES = ['options', 'grading', 'sync', 'backup', 'faqs', 'feedback', 'mic', 'privacy', 'clear', 'reset', 'delete'] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

/** The page about the app, at /#about. Nothing links to it, and it replaces the whole app (components/AboutPage.tsx). */
export const isAboutPage = () => location.hash.toLowerCase() === '#about';

export type LinkedPage =
  | { kind: 'view'; view: 'progress' | 'picker' | 'catechism' | 'settings' }
  | { kind: 'settings'; page: SettingsPage }
  | { kind: 'question'; id: number }
  | { kind: 'details'; id: number }
  | { kind: 'history' };

/** The page an address opens. A session and its review can't be opened from one, as they need answers that aren't kept. */
export function pageInUrl(hash: string): LinkedPage | null {
  const name = hash.slice(1).toLowerCase();
  if (name === 'history') return { kind: 'history' };
  for (const view of ['progress', 'picker', 'catechism', 'settings'] as const) if (VIEW_URL[view] === name) return { kind: 'view', view };
  const page = SETTINGS_PAGES.find((p) => name === `settings-${p}`);
  if (page) return { kind: 'settings', page };
  const q = /^q(\d+)(-history)?$/.exec(name);
  const id = Number(q?.[1]);
  if (!getAllQuestions().some((x) => x.id === id)) return null;
  return q![2] ? { kind: 'details', id } : { kind: 'question', id };
}
