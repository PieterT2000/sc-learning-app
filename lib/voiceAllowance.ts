/**
 * Keeps the reading voice inside Google's free allowance. Google charges past it with no stop of its own, so each
 * clip's characters are added to a monthly total in the database (`DB` in wrangler.jsonc), and once the total is
 * full the app uses the browser's voice until the next month.
 */
import { bindings, onCloudflare } from './cloudflare';

/** Google gives 4 million WaveNet characters a month, then charges $4 a million. The gap covers small differences in how it counts. */
export const MONTHLY_CHARS = 3_900_000;

/** Adds to the month's total and returns a row, or returns none and adds nothing if that would pass the limit. */
export const SPEND_SQL = `INSERT INTO voice_usage (month, chars) VALUES (?, ?)
  ON CONFLICT (month) DO UPDATE SET chars = chars + excluded.chars WHERE chars + excluded.chars <= ?
  RETURNING chars`;

/** The month as "2027-01", in the Pacific time that Google bills by. */
export const billingMonth = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' }).format(now);

type Db = { prepare(sql: string): { bind(...values: unknown[]): { first(): Promise<unknown> } } };

/** True if `chars` more fit in this month's allowance, and counts them. Not counted in `npm run dev`. */
export async function spendVoice(chars: number): Promise<boolean> {
  if (!onCloudflare()) return true;
  const { DB } = await bindings<{ DB: Db }>();
  return (await DB.prepare(SPEND_SQL).bind(billingMonth(), chars, MONTHLY_CHARS).first()) !== null;
}
