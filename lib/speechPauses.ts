/**
 * Pauses after each quoted phrase in spoken feedback, so a listener can hear
 * where what they said, or what the answer says, comes to an end.
 */

/** `pause` goes after every closing quote mark and any punctuation behind it. */
export const pauseAfterQuotes = (text: string, pause: string): string =>
  text.replace(/”[.,;:]?(?=\s|$)/g, (end) => end + pause);

/** For voices that only pause at punctuation: a comma where a quote runs on. */
export const commaAfterQuotes = (text: string): string => text.replace(/”(?=\s)/g, '”,');
