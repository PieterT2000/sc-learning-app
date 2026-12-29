/**
 * Which catechism the app is showing: the Shorter (blue accent) or the Larger (red). Swiping
 * across Home switches it. Everything that depends on it (questions, question sets, progress,
 * session history) reads `catechism` when it runs, and the app redraws from the top on a switch.
 */
export type CatechismId = 'shorter' | 'larger';

export let catechism: CatechismId = 'shorter';

const CHOICE_KEY = 'catechesis-choice-v1';

export function setCatechism(id: CatechismId): void {
  catechism = id;
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('larger', id === 'larger');
  try {
    window.localStorage.setItem(CHOICE_KEY, id);
  } catch {
    // blocked storage: the choice lasts until the page is closed
  }
}

/** The catechism last shown, so the app opens where it was left. */
export function savedCatechism(): CatechismId {
  try {
    return window.localStorage.getItem(CHOICE_KEY) === 'larger' ? 'larger' : 'shorter';
  } catch {
    return 'shorter';
  }
}

/** Runs something as if the given catechism were on show, such as reading the other one's progress. It must not wait for anything. */
export function inCatechism<T>(id: CatechismId, run: () => T): T {
  const shown = catechism;
  catechism = id;
  try {
    return run();
  } finally {
    catechism = shown;
  }
}

/** A storage key for the current catechism: the Larger's get a suffix, so its Q1 isn't the Shorter's Q1. */
export const storageKey = (key: string) => (catechism === 'larger' ? `${key}-larger` : key);

/** The current catechism's name, or the other one's. */
export const catechismName = (other = false) => ((catechism === 'larger') !== other ? 'Larger Catechism' : 'Shorter Catechism');
