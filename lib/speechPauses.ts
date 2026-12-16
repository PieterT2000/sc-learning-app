/**
 * Pauses before and after each quoted phrase in spoken feedback, so a listener
 * can hear where what they said, or what the answer says, begins and ends.
 */

/** `pause` goes before every opening quote mark, and after every closing one and its punctuation. */
export const pauseAroundQuotes = (text: string, pause: string): string =>
  text.replace(/“/g, `${pause}“`).replace(/”[.,;:]?(?=\s|$)/g, (end) => end + pause);

/** For voices that only pause at punctuation: commas where a quote runs on from the words around it. */
export const commasAroundQuotes = (text: string): string =>
  text.replace(/(\w) “/g, '$1, “').replace(/”(?=\s)/g, '”,');
