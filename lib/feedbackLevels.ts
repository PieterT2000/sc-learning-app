/**
 * How much the app shows and says after each answer, chosen in the session's
 * Options sheet and remembered in localStorage (see progressStore.ts).
 *
 * - none: the grade only.
 * - limited: the grade and the word chips.
 * - full: the grade, the feedback sentence and the word chips.
 *
 * Reading the catechism answer back is a separate setting (`readAnswer`).
 */
export type FeedbackLevel = 'full' | 'limited' | 'none';

export const DEFAULT_FEEDBACK_LEVEL: FeedbackLevel = 'full';

export const FEEDBACK_LEVELS: ReadonlyArray<{
  id: FeedbackLevel;
  label: string;
  blurb: string;
}> = [
  { id: 'full', label: 'Full', blurb: 'Grade, your graded answer, and a customised feedback message' },
  { id: 'limited', label: 'Limited', blurb: 'Grade and your graded answer' },
  { id: 'none', label: 'None', blurb: 'Only see your grade' },
];

/**
 * Settings saved before Full / Limited / None used four other levels. Maps
 * each to the new level, and whether it read the answer back.
 */
export function migrateFeedbackLevel(old: string): { level: FeedbackLevel; readAnswer: boolean } {
  if (old === 'brief') return { level: 'limited', readAnswer: false };
  if (old === 'repeat') return { level: 'limited', readAnswer: true };
  if (old === 'full-repeat') return { level: 'full', readAnswer: true };
  return { level: DEFAULT_FEEDBACK_LEVEL, readAnswer: false };
}
