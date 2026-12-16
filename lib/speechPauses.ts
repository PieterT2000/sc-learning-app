/**
 * Pauses before and after each quoted phrase in spoken feedback, so a listener
 * can hear where what they said, or what the answer says, begins and ends. Also
 * marks the words inside a quote that differ, for the voice to stress.
 */

/** Put round words to be stressed. Never shown: see `plainSpeech`. */
export const STRESS_OPEN = '⟦';
export const STRESS_CLOSE = '⟧';

/** The text without stress marks, for the screen and for voices that can't use them. */
export const plainSpeech = (text: string): string => text.replace(/[⟦⟧]/g, '');

/** Swaps each pair of stress marks for `open` and `close`; a mark without its pair is dropped. */
export const stressMarked = (text: string, open: string, close: string): string =>
  plainSpeech(text.replace(/⟦([^⟦⟧]*)⟧/g, (_, words) => `\u0000${words}\u0001`))
    .replace(/\u0000/g, open)
    .replace(/\u0001/g, close);

/** `pause` goes before every opening quote mark, and after every closing one and its punctuation. */
export const pauseAroundQuotes = (text: string, pause: string): string =>
  text.replace(/“/g, `${pause}“`).replace(/”[.,;:]?(?=\s|$)/g, (end) => end + pause);

/** For voices that only pause at punctuation: commas where a quote runs on from the words around it. */
export const commasAroundQuotes = (text: string): string =>
  text.replace(/(\w) “/g, '$1, “').replace(/”(?=\s)/g, '”,');
