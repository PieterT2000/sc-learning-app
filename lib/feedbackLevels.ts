/**
 * How much the app shows and says after each answer, chosen in the session's
 * Options sheet and remembered in localStorage (see progressStore.ts).
 *
 * One level sets both what is shown and what is said:
 * - full: shows the grade, the marked answer, the feedback sentence and the catechism answer; says the grade and the feedback sentence.
 * - limited: shows the grade and the marked answer; says the grade.
 * - none: shows and says the grade only.
 *
 * With "Separate visual and auditory feedback" on, a second level sets what is said (HEARD_LEVELS).
 */
export type FeedbackLevel = 'full' | 'limited' | 'none';

export const DEFAULT_FEEDBACK_LEVEL: FeedbackLevel = 'full';

export const FEEDBACK_LEVELS: ReadonlyArray<{
  id: FeedbackLevel;
  label: string;
  blurb: string;
}> = [
  { id: 'full', label: 'Full', blurb: 'Grade, graded answer, feedback and full answer' },
  { id: 'limited', label: 'Limited', blurb: 'Grade and graded answer' },
  { id: 'none', label: 'None', blurb: 'Only see your grade' },
];

/** What is said at each level when it is chosen apart from what is shown. The grade is always said. */
export const HEARD_LEVELS: typeof FEEDBACK_LEVELS = [
  { id: 'full', label: 'Full', blurb: 'Grade, feedback and full answer' },
  { id: 'limited', label: 'Limited', blurb: 'Grade and feedback' },
  { id: 'none', label: 'None', blurb: 'Only hear your grade' },
];

export const isFeedbackLevel = (v: unknown): v is FeedbackLevel => FEEDBACK_LEVELS.some((f) => f.id === v);

/** Levels saved before Full / Limited / None (brief, repeat, full-repeat) as the level they became. */
export function migrateFeedbackLevel(old: unknown): FeedbackLevel {
  if (isFeedbackLevel(old)) return old;
  if (old === 'brief' || old === 'repeat') return 'limited';
  return DEFAULT_FEEDBACK_LEVEL;
}
