/** Where people write to for help. Shown in the privacy policy and used by the microphone test's "Email diagnostics". */
export const SUPPORT_EMAIL = 'catechesis.support@gmail.com';

/** A link that opens the person's email app with a message ready to send; they check it and press Send themselves. */
export function mailtoLink(subject: string, body: string): string {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
