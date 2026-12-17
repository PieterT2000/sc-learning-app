import { SKIPPED_IN_BRONZE } from './scoringConfig';

export interface WordDiffResult {
  // op: -1 = missing from what the user said, 0 = correct, 1 = extra word the user added
  diffs: Array<{ op: -1 | 0 | 1; word: string }>;
}

function tokenize(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

// Scores for lining the two up. A matched word is worth far more than anything
// else, so the number of matched words is always as high as it can be; the two
// small scores only choose between line-ups that match the same number:
// meaningful words over small ones ("justice, and goodness" matches "goodness",
// not "and"), then longer unbroken runs of matched words.
const MATCH = 1000;
const MEANINGFUL = 1;
const RUN = 1;

/**
 * Lines up what was said against the answer word by word (the longest common
 * subsequence of words), keeping the answer's own spelling and punctuation.
 * `keyOf` decides when two words count as the same.
 */
export function wordLevelDiff(
  reference: string,
  hypothesis: string,
  keyOf: (word: string) => string
): WordDiffResult {
  const ref = tokenize(reference);
  const hyp = tokenize(hypothesis);
  const refKeys = ref.map(keyOf);
  const hypKeys = hyp.map(keyOf);
  const n = ref.length;
  const m = hyp.length;

  // best[i][j]: highest score for ref[i..] against hyp[j..].
  // matched[i][j]: the same, when ref[i] is matched with hyp[j] (or -Infinity).
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const matched = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(-Infinity));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (refKeys[i] === hypKeys[j]) {
        const worth = MATCH + (SKIPPED_IN_BRONZE.has(refKeys[i]) ? 0 : MEANINGFUL);
        matched[i][j] = worth + Math.max(best[i + 1][j + 1], matched[i + 1][j + 1] + RUN);
      }
      best[i][j] = Math.max(matched[i][j], best[i + 1][j], best[i][j + 1]);
    }
  }

  // Walk the best line-up from the start. Missed words come before extra ones.
  const diffs: WordDiffResult['diffs'] = [];
  let i = 0;
  let j = 0;
  let afterMatch = false;
  while (i < n || j < m) {
    // Straight after a match, matching again also earns the run score.
    if (i < n && j < m && matched[i][j] + (afterMatch ? RUN : 0) >= best[i][j]) {
      diffs.push({ op: 0, word: ref[i++] });
      j++;
      afterMatch = true;
      continue;
    }
    afterMatch = false;
    if (i < n && (j === m || best[i][j] === best[i + 1][j])) diffs.push({ op: -1, word: ref[i++] });
    else diffs.push({ op: 1, word: hyp[j++] });
  }
  return { diffs };
}
