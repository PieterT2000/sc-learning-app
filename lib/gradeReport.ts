/**
 * "This grade seems wrong" reports. A learner flags a result while practising (HandsFreeMode.tsx)
 * or on the review page (SessionSummary.tsx); flags wait in localStorage until they press Send,
 * when app/api/report emails them to support. A flag not sent by the time the review page is left
 * is discarded (app/page.tsx). Grading is done by code, so the question and what
 * was said are enough to reproduce a grade and turn it into a test case.
 */
import { gradeAnswer } from './scoring';
import type { Level } from './levels';
import shorter from './seed.json';
import larger from './seed-larger.json';
import type { CatechismId } from './catechism';

const STORAGE_KEY = 'catechism-voice-grade-reports-v1';

/** Most reports kept waiting, and sent in one email. */
export const MAX_REPORTS = 20;
/** The Larger's longest answer is about 1,800 characters. */
export const MAX_TRANSCRIPT = 3000;

const seedFor = (which?: CatechismId) => (which === 'larger' ? larger : shorter);

export const LEVEL_NAMES: Record<Level, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: 'No grade' };

export interface GradeReport {
  /** When it was flagged, as an ISO date. */
  at: string;
  /** Which catechism the question is from; missing in reports kept from before the Larger, which are the Shorter's. */
  catechism?: CatechismId;
  questionId: number;
  /** What was heard or typed. */
  transcript: string;
  /** The grade the app gave. */
  level: Level;
  /** Typed or edited in the text box, not graded as heard. */
  typed: boolean;
  /** The grade the learner thinks it should have been, if they said. */
  expected?: Level;
}

/** One report per question, answer and grade: flagging the same result again takes the flag off. */
export const reportKey = (r: Pick<GradeReport, 'catechism' | 'questionId' | 'transcript' | 'level'>) =>
  `${r.catechism === 'larger' ? 'larger ' : ''}${r.questionId}|${r.level}|${r.transcript.slice(0, MAX_TRANSCRIPT)}`;

const isLevel = (v: unknown): v is Level => typeof v === 'string' && Object.prototype.hasOwnProperty.call(LEVEL_NAMES, v);

/** The report if `raw` is one, else null. Used on what was stored and on what the route is sent. */
export function parseReport(raw: unknown): GradeReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.at !== 'string' || r.at.length > 40) return null;
  if (r.catechism !== undefined && r.catechism !== 'shorter' && r.catechism !== 'larger') return null;
  if (!Number.isInteger(r.questionId) || !seedFor(r.catechism).some((q) => q.id === r.questionId)) return null;
  if (typeof r.transcript !== 'string' || r.transcript.length > MAX_TRANSCRIPT) return null;
  if (!isLevel(r.level) || typeof r.typed !== 'boolean') return null;
  if (r.expected !== undefined && !isLevel(r.expected)) return null;
  return {
    at: r.at,
    ...(r.catechism !== undefined && { catechism: r.catechism as CatechismId }),
    questionId: r.questionId as number,
    transcript: r.transcript,
    level: r.level,
    typed: r.typed,
    ...(r.expected !== undefined && { expected: r.expected as Level }),
  };
}

/** The reports in a request body, or null if it isn't a list of 1 to MAX_REPORTS good ones. */
export function parseReports(raw: unknown): GradeReport[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_REPORTS) return null;
  const reports = raw.map(parseReport);
  return reports.every((r): r is GradeReport => r !== null) ? reports : null;
}

/** The email support gets. It grades each answer again, to show whether this version agrees. */
export function reportEmail(reports: GradeReport[], version: string): { subject: string; text: string } {
  const blocks = reports.map((r, i) => {
    const q = seedFor(r.catechism).find((x) => x.id === r.questionId)!;
    const again = gradeAnswer(q, r.transcript, r.catechism ?? 'shorter');
    const missing = [
      again.missingWords.length ? `missing words: ${again.missingWords.join(', ')}` : '',
      again.missingIdeas.length ? `missing ideas: ${again.missingIdeas.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    return [
      `${i + 1}) ${r.catechism === 'larger' ? 'Larger Catechism question' : 'Question'} ${q.id}: ${q.question}`,
      `Catechism answer: ${q.answer}`,
      `${r.typed ? 'Typed or edited' : 'Heard'}: "${r.transcript}"`,
      `Grade given: ${LEVEL_NAMES[r.level]}`,
      `Grade expected: ${r.expected ? LEVEL_NAMES[r.expected] : 'not said'}`,
      `This version grades it: ${LEVEL_NAMES[again.level]}${missing ? ` (${missing})` : ''}`,
      `Flagged: ${r.at}`,
    ].join('\n');
  });
  return {
    subject: reports.length === 1 ? `Grade report: ${reports[0].catechism === 'larger' ? 'Larger Catechism ' : ''}question ${reports[0].questionId}` : `Grade report: ${reports.length} answers`,
    text: `Grade reports from Catechesis (app version ${version})\n\n${blocks.join('\n\n')}\n`,
  };
}

// --- waiting on this device -----------------------------------------------------

export function loadReports(): GradeReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.map(parseReport).filter((r): r is GradeReport => r !== null) : [];
  } catch {
    return [];
  }
}

function save(reports: GradeReport[]): GradeReport[] {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
  } catch {
    // storage full or blocked: the flags last only for this visit
  }
  return reports;
}

export const isFlagged = (r: Pick<GradeReport, 'catechism' | 'questionId' | 'transcript' | 'level'>) =>
  loadReports().some((x) => reportKey(x) === reportKey(r));

/** Flags a result, or takes the flag off. Returns what is now waiting. */
export function toggleReport(report: Omit<GradeReport, 'at'>): GradeReport[] {
  const key = reportKey(report);
  const reports = loadReports();
  if (reports.some((x) => reportKey(x) === key)) return save(reports.filter((x) => reportKey(x) !== key));
  const added = { ...report, transcript: report.transcript.slice(0, MAX_TRANSCRIPT), at: new Date().toISOString() };
  return save([...reports, added].slice(-MAX_REPORTS)); // the oldest makes room
}

export function setExpected(key: string, expected: Level | undefined): GradeReport[] {
  return save(loadReports().map((r) => (reportKey(r) === key ? { ...r, expected } : r)));
}

export function removeReports(sent: GradeReport[]): GradeReport[] {
  const keys = new Set(sent.map(reportKey));
  return save(loadReports().filter((r) => !keys.has(reportKey(r))));
}

export function clearReports(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // blocked storage - nothing was kept anyway
  }
}

let sending: Promise<boolean> | null = null;

/** The send already on its way, if any. */
export const pendingSend = () => sending;

/**
 * Emails the reports and takes them off the waiting list; true once the server has sent them.
 * While a send is on its way, asking again only waits for that one, so nothing is emailed twice
 * however the page is moved about.
 */
export function sendReports(reports: GradeReport[]): Promise<boolean> {
  sending ??= fetch('/api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reports }),
  })
    .then(
      (res) => {
        if (res.ok) removeReports(reports);
        return res.ok;
      },
      () => false
    )
    .finally(() => {
      sending = null;
    });
  return sending;
}
