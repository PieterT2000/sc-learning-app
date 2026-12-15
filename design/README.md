# UI redesign

A rethink of the app's screens, done one screen at a time. The work is about layout and flow (wireframes), not colour, type or branding.

## How each screen is designed

1. Choose the screen.
2. Discuss ideas and agree a direction.
3. Make 3 to 5 mockups.
4. Pick a favourite, or combine parts of several.
5. Remake the mockup until it's right.
6. Approve it, then move to the next screen.

Mockups are greyscale HTML files in this folder, sized to a phone (375 × 760). Colour is only used where it carries meaning: grade colours on the progress bar, the medals, and the green/red word chips.

To view them, open the files directly in a browser.

## Approved

All three approved screens work together in [hands-free/session.html](hands-free/session.html): four questions with working settings, listening, editing and results.

### Listening screen

The screen while the app listens for your answer.

- **Top:** section title on the left, `3 / 12` on the right, and a progress bar with one segment per question, coloured by the grade given (gold, silver, bronze, dark grey for no grade, light grey for not yet answered). The current question is a taller outlined segment.
- **Question:** "Question 11" above the question in large type (34px).
- **Listening circle:** voice bars inside a circle. The ring around it fills during silence and empties when you speak; a full ring means the answer is sent. With ∞ listening time the ring doesn't fill.
- **Tap anywhere in the middle to mute.** The bars become a crossed-out mic, the circle greys out and the ring stops filling, so a muted pause is never graded. Tap again to carry on.
- **No other text on the screen.**
- **Bottom controls:** End, Settings (cog), Done (large, centre), Skip. Repeat is removed. Skip (move on without answering) is new.

### Settings sheet

Opened from the cog. It rises from the bottom in about 0.2s over a blurred view of the session, and the session pauses while it's open. Each setting is four words or fewer.

| Group | Setting | Control |
| --- | --- | --- |
| Feedback | Full / Limited / None | radio buttons |
| Feedback | Read answer back | on/off |
| Answering | Hands-free | on/off |
| Answering | Edit text before submitting | on/off |
| Listening time | 1.5s / 10s / 30s / ∞ | radio buttons |

The sheet ends with the line "Settings will take effect from the next question."

- **Feedback** controls both what's shown and what's spoken. None: grade only. Limited: grade and word chips. Full: grade, feedback sentence and word chips. It replaces the old Brief/Full choice; "Read answer back" stays a separate toggle.
- **Hands-free** off means no countdown after the result: you tap Next. Listening still ends on its own after the listening time.
- **Edit text before submitting** replaces the separate Speak & edit mode, so there is one session screen.
- **Listening time:** 1.5 seconds replaces 3 seconds as the shortest. ∞ only sends the answer when you tap Done.

### Edit screen

Shown after listening when "Edit text before submitting" is on.

- Same top, question and bottom controls as the listening screen (End, Settings, Done, Skip).
- Your answer appears in a text box below the question.
- Words that were probably misheard have a dotted underline. Tapping one opens a pop-up right under the word with one or two suggestions; the keyboard stays down.
- A word you've changed has a solid underline. Tapping it again offers the other choices, including the word that was heard, so going back is just another choice. There is no undo button.
- Tapping anywhere else in the box brings up the keyboard. The question shrinks to make room and the bottom controls are hidden. The bar above the keyboard has ⌄ (hide keyboard) and Done (submit).
- No re-recording and no clear-all button.

### Result screen

- The listening circle turns into a medal and moves to the middle of the screen. The question shrinks to the top. The grade and its blurb ("Bronze", "Getting there") appear under the medal.
- Medals are metal only, no ribbon. No grade is an empty outline.
- **Feedback None:** stays like that.
- **Feedback Limited or Full:** after a moment, the medal shrinks and moves up beside the grade, and the word chips appear below. Full adds the feedback sentence above the chips.
- **Hands-free on:** a ring around the medal counts down to the next question. Tap anywhere in the middle to pause: the medal dims and a pause symbol sits over it.
- The raw "You said: …" line is removed; the word chips already show it.
- **Bottom controls:** End, Settings, Next. Skip is hidden.

## For implementation

- **Mishearing dictionary.** The suggestions on the edit screen come from a JSON dictionary of words Whisper commonly mishears, each with one or two suggestions. Developers will add to it as testing finds new mishearings, so it needs thorough documentation: its format, how to add an entry, and how to check a change.
- **Grading doesn't change.** The mockup's grading is a stand-in that counts word differences; the app keeps `lib/scoring.ts`.
- **Settings that change meaning:** the Feedback setting (Full/Limited/None) replaces the four current feedback levels, the Hands-free toggle is new, and the shortest listening time becomes 1.5 seconds.
- **Removed:** the Speak & edit mode, the Repeat Question button and the "You said" line.
- **New:** Skip, tap-to-mute, tap-to-pause on the result, and the mishearing suggestions.

## Next

In order:

1. **Session summary:** the screen at the end of a session. Can reuse the medals, word chips and progress bar.
2. **Home**, where sessions start. Settings now lives in the session, so Home may not need its own Settings screen.
3. **Progress grid** (all 107 questions).
4. **Question picker.**
5. **First-run screen**, which doesn't exist yet.

Not yet decided: what happens to the overview screen Hands-Free shows before a session starts.

