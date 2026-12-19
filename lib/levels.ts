// Kept apart from scoring.ts so Home can use these without loading the grading dictionary.
export type Level = 'none' | 'bronze' | 'silver' | 'gold';

export const LEVEL_RANK: Record<Level, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };

export const LEVEL_LABELS: Record<Level, string> = {
  none: 'No grade',
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
};

export const LEVEL_BLURBS: Record<Level, string> = {
  none: 'A key idea is missing',
  bronze: 'Getting there',
  silver: 'Almost there',
  gold: 'Word perfect',
};
