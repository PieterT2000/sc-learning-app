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

The approved session screens work together in [hands-free/session.html](hands-free/session.html): four questions with working settings, listening, editing, results and the session summary.

### Listening screen

The screen while the app listens for your answer.

- **Top:** section title on the left; `3 / 12` and Options (three dots in its own circle) on the right, on the same row; and below them a progress bar with one segment per question, coloured by the grade given (gold, silver, bronze, dark grey for no grade, light grey for not yet answered). The current question is a taller outlined segment.
- **Question:** "Question 11" above the question in large type (34px).
- **Listening circle:** voice bars inside a circle. The ring around it fills during silence and empties when you speak; a full ring means the answer is sent. With ∞ listening time the ring doesn't fill.
- **Tap anywhere in the middle to mute.** The bars become a crossed-out mic, the circle greys out and the ring stops filling, so a muted pause is never graded. Tap again to carry on.
- **No other text on the screen.**
- **Bottom controls:** End session, Restart, Submit (large, centre), Skip. Restart clears what was heard, reads the question again and listens again. Skip (move on without answering) is new.

### Options sheet

Opened from Options (three dots, top right). The same sheet is reachable from the app Settings page as "Learning options". It rises from the bottom in about 0.2s over a blurred view of the session, and the session pauses while it's open. Each setting is four words or fewer.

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
- **Listening time:** 1.5 seconds replaces 3 seconds as the shortest. ∞ only sends the answer when you tap Submit.

### Edit screen

Shown after listening when "Edit text before submitting" is on.

- Same top, question and bottom controls as the listening screen (End session, Restart, Submit, Skip).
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
- **Bottom controls:** End session and Next. Options stays at the top right.

### Session summary

Shown when you tap End session or finish the last question.

- **Top:** the section title, larger than during the session, and the progress bar coloured by grade. The question count and Options are hidden.
- **Opening view:** the four medals (Gold, Silver, Bronze, no grade) large, each with its count. Below them, a row of three figures: questions answered, time taken, and ↑ improved (questions whose overall mark went up). Then "Tap a medal to see your answers". Nothing moves until you tap.
- No "Well done" headline, and nothing says the session ended early.
- **Tap a medal:** the medals and the row of figures shrink and glide into a row at the top, and the answers with that medal rise in underneath. Each answer shows its word chips and the catechism answer.
- **At the top:** tap another medal to switch, or tap "improved" to see the questions that went up (each with its mark before → after). Tap the selected one again to see every answer, weakest first; tap a question to open it. A medal with a count of 0 can't be tapped.
- **Back:** swipe down, or scroll up, at the top of the list to return to the opening view.
- The ↑ mark on improved questions always shows.
- **Bottom controls:** Retry ungraded, Done (large, centre), Retry silver and below. Each retry starts a session of just those questions, and greys out when there are none. Options is not on this screen.

### Home

The approved mockup is [home/home-v2.html](home/home-v2.html). Home is the title "Catechesis", a round stained-glass window, three links (Categories, Catechism, Settings) and an outline **Start** button.

- **The window** is the user's progress, and something they will want to show others. The outer ring has a pane for each of the 107 questions, starting at the top and running clockwise. An unlearned pane is clear glass. A learned pane takes its medal colour. The middle has a petal for each of the nine categories (God, Fall, Salvation, Benefits of Salvation, Moral Law, Ten Commandments, Keeping the law, Word and Sacraments, Prayer), spanning the same angle as that category's questions. A petal colours in only when every question in the category has reached a medal, and shows the lowest medal across the category. The very centre is clear glass until every question has a medal; then it becomes a coin of the lowest medal across the whole catechism, each with its own Reformation symbol: an open Bible for bronze, a dove for silver and the burning bush for gold. The coins are there for the joy of reaching each level; see [window/coins.html](window/coins.html).
- **The sky** behind the window shows through the clear panes, with no landscape. Time of day comes from the phone's clock, with hours that shift by season. Weather is never real weather: it is picked at random, weighted by the season (summer mostly sun with some rain, winter the reverse), and holds for three hours. Seasons come from the date, flipped for the southern hemisphere when the phone's clock goes forward for summer in January rather than July. The app never asks for location. At night the glass darkens. How the weather looks in the mockup is not right yet, and gets reworked when the window is designed and built.
- **Tapping the window** spins it towards you and fades into the window's own page.
- **Start** always reads just "Start". For now it starts the first category, God (Q1–12). Later it will start the set recommended for the user; what it recommends is not decided.
- **Share** is not on Home. It is a row on the Settings page.
- **Settings** is a page of rows, each opening a sheet in the style of the session's Options sheet: Learning options (the Options sheet), Reading voice, Test microphone, Text size, Sky, Share your window, Back up progress, Reset progress, About.

#### The real window comes first

The mockups draw the window as a flat wireframe. The real one must look like a window: a round wooden frame, lead between the panes, glass you can see is glass, and rain that runs and sticks on the glass as it does in life. The window needs its own design session and its own mockups, and that work must be done before Home is built. It is not to be added on as part of building Home.

#### The Larger Catechism's window

The approved layout is B, the octagon, in [larger-window/layouts.html](larger-window/layouts.html). It uses the same glass, lead, sky and coins as the Shorter's round window. The other four layouts on that page were not chosen.

- **Layers:** the two divisions are layers, with what we are to do built round what we are to believe. From the middle out: the centre, Division 1's nine categories, Division 1's questions (Q1–90), Division 2's five categories, Division 2's questions (Q91–196). Broad lead separates the layers.
- **Panes:** one per question, 196 in all. Each ring starts at the middle of the top side and runs clockwise. The inner ring has 12 panes on the top and bottom sides and 11 on the others; the outer ring has 14 and 13. Every corner falls between two panes.
- **Categories:** each petal spans exactly its own questions and colours in by the same rule as the Shorter's.
- **Centre:** clear glass until every question has a medal, then the coin. Tapping it picks the whole catechism.
- **Opening:** it builds from the middle out, one layer at a time.
- **Turning:** it does not turn when a category is picked.

### The window's page

The approved mockup is [window/page-final.html](window/page-final.html). Opened by tapping the window on Home; it is the progress page and the progress grid.

- **Header:** ‹ (back to Home, the window spinning back), "Your window", ▶ and ↗ Share.
- **Window:** small (230px) at the top, and scrolls away as you go down the grid.
- **Grid:** a plain heading for each division, then each category's title and range with its questions as numbered squares coloured by medal. The squares run on with the same gap throughout a category; nothing marks where sections start.
- **Opening:** the squares start on their panes in the window and fly out into the grid.
- **Selecting:**
  - Tap a pane or square to select that question, and again to unselect it.
  - Drag from one question to another, in the window or the grid, to select everything between them in question order. A drag that starts on a selected question unselects instead. Holding near the top or bottom edge while dragging scrolls the grid.
  - Tap a petal or a category title for the whole category. The window spins, the shortest way round, to put it at the top.
  - Tap the middle of the window for the whole catechism.
  - Tap a gap to clear everything.
  - Divisions and sections can't be selected here; that's for the Categories page.
- **Start button:** rises from the bottom while anything is selected and names it ("Start · Question 5", "Start · 11 questions", "Start · Ten Commandments", "Start · The whole catechism"). It goes when nothing is selected.
- **▶** plays your history: the window and grid empty, then fill in the order you learned the questions, with the date and count under the window.
- **↗ Share** opens the same share sheet as Settings.

### Categories

The approved mockup is [categories/categories-final.html](categories/categories-final.html). Opened from Categories on Home; it replaces the question picker. Choosing by area only: no single questions and no progress.

- **Layout:** the booklet's contents page. "Contents" at the top, then the whole catechism, the divisions as part titles, the categories as chapters and the sections as entries beneath them. Each line shows its question range where a page number would be, after a dotted leader. Names are exactly those in `lib/questionSets.ts`.
- **Choosing:** tap any line to choose that area, and again to unchoose it. Several areas can be chosen at once. A ✓ marks a chosen line; lines inside a chosen area are lightly shaded to show they're included.
- **Areas inside areas:** choosing a larger area replaces any chosen areas inside it; choosing a smaller area inside a chosen one swaps the larger one for it.
- **Start button:** rises from the bottom while anything is chosen, as on the window's page: "Start · Fall · 7 questions · Q13–19", or "Start · 2 areas · 9 questions · Creation, Fall". The session is exactly what was chosen.

### Catechism

The approved mockup is [catechism/grid.html](catechism/grid.html). Opened from Catechism on Home; the full catechism as a reference. Finding any question takes two taps. There is no history page.

- **Grid:** all 107 questions as numbered squares, all the same grey, in nine columns close to the edges of the page. No headings and no medal colours.
- **Title:** "Catechism", with ‹ on the left and a search icon on the right. It sits over the grid with a white fade behind it, so the grid runs up underneath it.
- **First tap:** anywhere on the grid zooms in three times around that spot, and each square shows its number and question wording. Drag to look around. The grid always stays between the title and the bottom of the page, so the square you tapped is never hidden.
- **Second tap:** on a square zooms in further on it, and in the same movement the square grows taller inside the grid until it fills the page. The rows around it are pushed outwards until only their edges show, so you are still in the grid. The box stays grey with its top and bottom edges visible. Its text appears small as soon as you tap and fades in as it grows.
- **In the box:** the question with its number in front ("8. How doth God execute his decrees?"), the answer, then the scripture references, each with its verse written out underneath. No category, no headings. Text size never changes; a long question scrolls inside the box, with no scroll bar.
- **Zooming out:** when zoomed in, the bottom of the page is shaded dark with "Tap to zoom out". Tapping it goes back one step (open box → zoomed grid → whole grid). ‹ at the top left does the same, and goes back to Home from the whole grid.
- **Start button:** rises from the bottom when a question is open, with the same movement as on the window's page and Categories, but floating over the page with no white bar behind it. It says "Start · Question 8" only. When it rises, "Tap to zoom out" moves up above it.
- **Search:** the search icon opens a search box at the top while the grid stays in view. Once you type, matches appear over a blurred grid, each showing the question number, the question and the answer, with the search words marked. It matches the number, the question or the answer. Choosing one zooms the grid onto it.
- **For implementation:** the Start button should be a colour that stands out, such as blue, not the dark grey of the mockup. The scripture references need a source: the mockup uses sample references in the King James Version, which is free to use.

## For implementation

- **Mishearing dictionary.** The suggestions on the edit screen come from a JSON dictionary of words Whisper commonly mishears, each with one or two suggestions. Developers will add to it as testing finds new mishearings, so it needs thorough documentation: its format, how to add an entry, and how to check a change.
- **Grading doesn't change.** The mockup's grading is a stand-in that counts word differences; the app keeps `lib/scoring.ts`.
- **Settings that change meaning:** the Feedback setting (Full/Limited/None) replaces the four current feedback levels, the Hands-free toggle is new, and the shortest listening time becomes 1.5 seconds.
- **Removed:** the overview screen before a session (every way of starting already says exactly what to practise), the Speak & edit mode, the Repeat Question button and the "You said" line.
- **New:** Skip, tap-to-mute, tap-to-pause on the result, the mishearing suggestions, and on the summary the time taken and the two retry buttons.
- **Summary changes:** the "Practise the N with no grade / below Gold" button becomes two buttons (Retry ungraded, Retry silver and below); the grade tiles, "Moved up" sentence and "Tap a question…" line are replaced by the medal view. The session needs to record its start time.

## The pages linked from Home

Each page has one job, so it's clear what belongs where.

- **The window's page** (tap the window): progress. How am I getting on, and where is my weak spot? It is also the progress grid. Here you can select single questions, a category, or the whole catechism (from the centre of the window), and start a session on them.
- **Categories:** choose by category, to focus on one area. Divisions, categories and sections can all be chosen here.
- **Catechism:** the full catechism as a reference, with scripture references.

A later idea: ask Roderick Lawson for permission to add his notes to the Catechism page.

## Next

In order:

1. **First-run screen**, which doesn't exist yet: asking for the microphone and introducing the window.
2. **When things go wrong:** microphone permission denied, no speech heard, no connection to the speech service, and typing when there's no microphone.

## Where the built app differs

All the approved screens are built. These changes were made while building them:

- **Home:** Start is "Jump in" in the middle of the page, under "Tap the window to view your progress", with a "Practise Category" button below it. Catechism and Settings are text links. The window is still the flat wireframe version, with a pale sky and drifting clouds instead of the weather.
- **Settings:** Reading voice, Text size, Sky, Share your window and About are not built. Back up progress is called "Export or import progress", Test microphone is called "Microphone test", and How grading works, Session history and Privacy policy are added.
- **Window's page:** Share has no separate Message button; the phone's share menu covers it.
- **Catechism:** the number of columns is whatever keeps the squares closest to square (8 on most phones), and the grid can be pinched and dragged at any zoom. The Start button and icons are blue.
