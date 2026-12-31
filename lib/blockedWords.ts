/**
 * Usernames refused before anyone sees them. Only the server loads this. It catches the common ones; the rest are
 * removed by hand on the review page (/admin).
 */

// Refused anywhere in a name, so only words that aren't part of ordinary ones.
const ANYWHERE = [
  'fuck', 'shit', 'cunt', 'bitch', 'bastard', 'wank', 'bollock', 'arsehole', 'asshole', 'dickhead', 'motherf', 'blowjob', 'handjob', 'whore', 'slut',
  'porn', 'hentai', 'penis', 'vagina', 'dildo', 'orgasm', 'masturbat', 'pedo', 'paedo', 'molest', 'rapist',
  'nigger', 'nigga', 'faggot', 'tranny', 'retard', 'kike', 'wetback', 'chink', 'hitler', 'nazi', 'kkk', 'killyourself',
  // Names that would pass for ours.
  'catechesis', 'moderator', 'administrator',
];
// Refused only as a whole word, between underscores, numbers or the ends of the name.
const WHOLE = ['ass', 'arse', 'cock', 'dick', 'tit', 'tits', 'cum', 'sex', 'sexy', 'xxx', 'anal', 'rape', 'fag', 'spic', 'coon', 'paki', 'piss', 'twat', 'crap', 'poo', 'kys', 'nude', 'nudes', 'admin', 'support', 'official', 'mod', 'staff'];

const LOOKALIKE: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b' };

export function allowedUsername(name: string): boolean {
  const lower = name.toLowerCase();
  const read = lower.replace(/\d/g, (d) => LOOKALIKE[d] ?? d).replace(/_/g, '');
  // With digits read as letters, and with them left out ("f1uck").
  if (ANYWHERE.some((w) => read.includes(w) || lower.replace(/[^a-z]/g, '').includes(w))) return false;
  return ![...lower.split(/[^a-z]+/), read].some((w) => WHOLE.includes(w));
}
