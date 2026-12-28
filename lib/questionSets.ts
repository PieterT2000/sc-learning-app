/**
 * Named collections of catechism questions the user can choose to be quizzed
 * on, picked on the Home screen. Each set is a contiguous inclusive id range
 * (ids 1..107 in the Shorter Catechism, 1..196 in the Larger).
 *
 * The sets nest in four levels, shown as the contents page on Categories:
 * the whole catechism, its two divisions, the larger categories, and the
 * sections from the contents page of the study booklet. A set's parent is the
 * set one level up whose range contains it.
 */
import { catechism } from './catechism';

export interface QuestionSet {
  id: string;
  label: string; // shown on Categories and as the session title
  level: 0 | 1 | 2 | 3; // 0 whole catechism, 1 division, 2 category, 3 section
  from: number; // inclusive question id
  to: number; // inclusive question id
  blurb?: string; // one line shown on Home when this set is chosen
}

export const ALL_SET_ID = 'all';

const SHORTER_SETS: ReadonlyArray<QuestionSet> = [
  { id: ALL_SET_ID, label: 'Westminster Shorter Catechism', level: 0, from: 1, to: 107 },

  // --- divisions ----------------------------------------------------
  {
    id: 'd1',
    label: 'Division 1: What we are to believe',
    level: 1,
    from: 1,
    to: 38,
    blurb: 'God, creation and providence, the fall, and salvation in Christ.',
  },
  {
    id: 'd2',
    label: 'Division 2: What we are to do',
    level: 1,
    from: 39,
    to: 107,
    blurb: 'The moral law and the Ten Commandments, the way to be saved, and the means of grace.',
  },

  // --- categories ---------------------------------------------------
  { id: 'c1', label: 'God', level: 2, from: 1, to: 12 },
  { id: 'c2', label: 'The Fall', level: 2, from: 13, to: 19 },
  { id: 'c3', label: 'Salvation', level: 2, from: 20, to: 31 },
  { id: 'c4', label: 'Benefits of Salvation', level: 2, from: 32, to: 38 },
  { id: 'c5', label: 'Moral Law', level: 2, from: 39, to: 44 },
  { id: 'c6', label: 'Ten Commandments', level: 2, from: 45, to: 81 },
  { id: 'c7', label: 'Keeping the law', level: 2, from: 82, to: 88 },
  { id: 'c8', label: 'Word and Sacraments', level: 2, from: 89, to: 97 },
  { id: 'c9', label: 'Prayer', level: 2, from: 98, to: 107 },

  // --- sections (booklet contents page) -------------------------------
  { id: 's1', label: 'Introductory', level: 3, from: 1, to: 3 },
  { id: 's2', label: 'What God is', level: 3, from: 4, to: 6 },
  { id: 's3', label: 'What God has done', level: 3, from: 7, to: 8 },
  { id: 's4', label: 'Creation', level: 3, from: 9, to: 10 },
  { id: 's5', label: 'Providence', level: 3, from: 11, to: 12 },
  { id: 's6', label: 'How man sinned', level: 3, from: 13, to: 15 },
  { id: 's7', label: "Consequences of man's sin", level: 3, from: 16, to: 19 },
  { id: 's8', label: 'Salvation', level: 3, from: 20, to: 22 },
  { id: 's9', label: "Christ's work in salvation", level: 3, from: 23, to: 28 },
  { id: 's10', label: "The Spirit's work in salvation", level: 3, from: 29, to: 31 },
  { id: 's11', label: 'The benefits of salvation in this life', level: 3, from: 32, to: 36 },
  { id: 's12', label: 'The benefits of salvation after this life', level: 3, from: 37, to: 38 },
  { id: 's13', label: 'The moral law', level: 3, from: 39, to: 44 },
  { id: 's14', label: 'The First Commandment', level: 3, from: 45, to: 48 },
  { id: 's15', label: 'The Second Commandment', level: 3, from: 49, to: 52 },
  { id: 's16', label: 'The Third Commandment', level: 3, from: 53, to: 56 },
  { id: 's17', label: 'The Fourth Commandment', level: 3, from: 57, to: 62 },
  { id: 's18', label: 'The Fifth Commandment', level: 3, from: 63, to: 66 },
  { id: 's19', label: 'The Sixth Commandment', level: 3, from: 67, to: 69 },
  { id: 's20', label: 'The Seventh Commandment', level: 3, from: 70, to: 72 },
  { id: 's21', label: 'The Eighth Commandment', level: 3, from: 73, to: 75 },
  { id: 's22', label: 'The Ninth Commandment', level: 3, from: 76, to: 78 },
  { id: 's23', label: 'The Tenth Commandment', level: 3, from: 79, to: 81 },
  { id: 's24', label: 'Penalty of the law', level: 3, from: 82, to: 84 },
  { id: 's25', label: 'The way to be saved', level: 3, from: 85, to: 88 },
  { id: 's26', label: 'The Bible as a means of grace', level: 3, from: 89, to: 90 },
  { id: 's27', label: 'The sacraments as a means of grace', level: 3, from: 91, to: 93 },
  { id: 's28', label: 'Baptism', level: 3, from: 94, to: 95 },
  { id: 's29', label: "The Lord's Supper", level: 3, from: 96, to: 97 },
  { id: 's30', label: 'Prayer as a means of grace', level: 3, from: 98, to: 99 },
  { id: 's31', label: "The Lord's Prayer", level: 3, from: 100, to: 107 },
];

// ponytail: no sections yet; the categories follow the Larger Catechism's own order of topics.
const LARGER_SETS: ReadonlyArray<QuestionSet> = [
  { id: ALL_SET_ID, label: 'Westminster Larger Catechism', level: 0, from: 1, to: 196 },

  { id: 'd1', label: 'Division 1: What we are to believe', level: 1, from: 1, to: 90, blurb: 'God, his decrees, the fall, Christ the Mediator, and the benefits of his mediation.' },
  { id: 'd2', label: 'Division 2: What we are to do', level: 1, from: 91, to: 196, blurb: 'The moral law and the Ten Commandments, the Word, the sacraments and prayer.' },

  { id: 'c1', label: 'Introduction', level: 2, from: 1, to: 5 },
  { id: 'c2', label: 'God', level: 2, from: 6, to: 11 },
  { id: 'c3', label: 'Decrees, creation and providence', level: 2, from: 12, to: 20 },
  { id: 'c4', label: 'The Fall', level: 2, from: 21, to: 29 },
  { id: 'c5', label: 'The covenant of grace', level: 2, from: 30, to: 35 },
  { id: 'c6', label: 'Christ the Mediator', level: 2, from: 36, to: 56 },
  { id: 'c7', label: 'The Church', level: 2, from: 57, to: 64 },
  { id: 'c8', label: 'Benefits in this life', level: 2, from: 65, to: 81 },
  { id: 'c9', label: 'Glory', level: 2, from: 82, to: 90 },
  { id: 'c10', label: 'Moral Law', level: 2, from: 91, to: 98 },
  { id: 'c11', label: 'Ten Commandments', level: 2, from: 99, to: 152 },
  { id: 'c12', label: 'Faith, repentance and the Word', level: 2, from: 153, to: 160 },
  { id: 'c13', label: 'Sacraments', level: 2, from: 161, to: 177 },
  { id: 'c14', label: 'Prayer', level: 2, from: 178, to: 196 },
];

/** The current catechism's sets (lib/catechism.ts), from the largest level down. */
export const questionSets = (): ReadonlyArray<QuestionSet> => (catechism === 'larger' ? LARGER_SETS : SHORTER_SETS);

export function questionSetById(id: string): QuestionSet {
  return questionSets().find((s) => s.id === id) ?? questionSets()[0];
}

/** Size (question count) of a set. */
export function questionSetSize(id: string): number {
  const set = questionSetById(id);
  return set.to - set.from + 1;
}

/** Inclusive id range -> explicit list of question ids. */
export function idsForQuestionSet(id: string): number[] {
  const set = questionSetById(id);
  const ids: number[] = [];
  for (let i = set.from; i <= set.to; i++) ids.push(i);
  return ids;
}

/** Sets one level down whose range sits inside this set's range. */
export function childSets(parent: QuestionSet): QuestionSet[] {
  return questionSets().filter(
    (s) => s.level === parent.level + 1 && s.from >= parent.from && s.to <= parent.to,
  );
}

const lastId = () => questionSets()[0].to;

/**
 * What the review page's Next runs after a session. A session titled after a
 * set (a category, section, division) goes on to the next set at the same
 * level. Any other session goes on to as many questions as it had, starting
 * after the last one: one question leads to the next question. Null at the end
 * of the catechism.
 */
export function nextSession(title: string, ids: number[]): { title: string; ids: number[] } | null {
  const max = Math.max(...ids);
  // Labels can repeat ("Salvation"), so the set must also hold the session's questions:
  // all of them first, else (after a retry) just these.
  const named = questionSets().filter((s) => s.label === title && ids.every((id) => id >= s.from && id <= s.to));
  const set = named.find((s) => s.to - s.from + 1 === ids.length) ?? named[0];
  if (set) {
    const next = questionSets().find((s) => s.level === set.level && s.from === set.to + 1);
    return next ? { title: next.label, ids: idsForQuestionSet(next.id) } : null;
  }
  if (max >= lastId()) return null;
  const to = Math.min(lastId(), max + ids.length);
  const next = Array.from({ length: to - max }, (_, i) => max + 1 + i);
  return { title: next.length === 1 ? `Question ${next[0]}` : `Questions ${next[0]}–${to}`, ids: next };
}

/**
 * The areas that make up these questions, for opening them on Categories: the
 * largest whole areas they contain, and for any question left over, its section.
 */
export function setsCovering(ids: number[]): QuestionSet[] {
  const have = new Set(ids);
  const out: QuestionSet[] = [];
  const within = (id: number) => out.some((s) => id >= s.from && id <= s.to);
  // questionSets() runs from the largest level down, so a larger area is taken first.
  for (const s of questionSets()) {
    if (within(s.from)) continue;
    let whole = true;
    for (let i = s.from; i <= s.to && whole; i++) whole = have.has(i);
    if (whole) out.push(s);
  }
  for (const id of ids) {
    const section = questionSets().find((s) => s.level === 3 && id >= s.from && id <= s.to);
    if (section && !within(id)) out.push(section);
  }
  return out.sort((a, b) => a.from - b.from);
}

/** The whole areas these questions make up, with none left over; else null. */
export function wholeAreas(ids: number[]): QuestionSet[] | null {
  const sets = setsCovering(ids);
  // The sets don't overlap, so they hold exactly these questions only if their sizes add up to them.
  const size = sets.reduce((n, s) => n + s.to - s.from + 1, 0);
  return sets.length && size === new Set(ids).size ? sets : null;
}

/** "God and The Fall", "The First and Second Commandments"; null for more than three areas, too long for a button. */
export function areasTitle(sets: QuestionSet[]): string | null {
  if (!sets.length || sets.length > 3) return null;
  const and = (xs: string[]) => (xs.length < 2 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const sorted = [...sets].sort((a, b) => a.from - b.from);
  const nth = sorted.map((s) => /^The (\w+) Commandment$/.exec(s.label)?.[1]);
  if (sorted.length > 1 && nth.every(Boolean)) return `The ${and(nth as string[])} Commandments`;
  return and(sorted.map((s) => s.label));
}
