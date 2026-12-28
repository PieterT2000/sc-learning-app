import { catechism } from './catechism';

/** The current catechism's proof texts by question: each a reference and its verses. Fetched when first needed, as they are large. */
export const loadScripture = (): Promise<Record<string, string[][]>> =>
  (catechism === 'larger' ? import('./scripture-larger.json') : import('./scripture.json')).then((m) => m.default as Record<string, string[][]>);
