# Catechesis

**Live:** <https://catechesis.co.uk>

A voice first experience for memorising the Westminster Shorter and Larger Catechisms.

Learn completely hands-free by a tool specifically trained on the nuances and details of the catechism.

# Contributing

1. Check the work fits [docs/scope.md](docs/scope.md), and pick from [docs/roadmap.md](docs/roadmap.md) if you're looking for something to do.
2. Set the app up ([Setup](#setup)) and make a branch from `main`, named as in [docs/pr-conventions.md](docs/pr-conventions.md).
3. Run the [checks](#checks), then open a pull request into `main`. CI runs the same checks.
4. Merging to `main` puts the change live once CI passes: see [docs/deployment.md](docs/deployment.md).

For questions and bugs, open an [issue](https://github.com/MunnsCode/Catechesis/issues).

## Docs

- [docs/scope.md](docs/scope.md): the aim, what's in v1, what comes after
- [docs/roadmap.md](docs/roadmap.md): open work
- [docs/ideas.md](docs/ideas.md): possible features not yet planned
- [docs/session-history.md](docs/session-history.md): what each session saves, and the questions it answers
- [design/README.md](design/README.md): the approved screens of the UI redesign
- [docs/pr-conventions.md](docs/pr-conventions.md): branch names, PR titles and commit messages
- [docs/deployment.md](docs/deployment.md): how the live site is deployed
- [android/README.md](android/README.md): the Android app and its home-screen widgets
- [docs/production-plan.md](docs/production-plan.md): the steps to a public launch

## Setup

```bash
npm install
cp .env.example .env.local   # then add your keys (below)
npm run dev                  # http://localhost:3000
```

### Keys

**OpenAI** for speech-to-text. Make a key at <https://platform.openai.com/api-keys>. It is paid, about $0.0045 a minute of speech for `gpt-transcribe` (check the current price), so a ten-second answer costs well under a tenth of a cent.

```
OPENAI_API_KEY=sk-...
```

If OpenAI fails, the app switches to typing. To try other models, set `STT_PROVIDERS` to a comma-separated list of the names in `lib/stt/providers.ts`; each is tried in turn.

**Google Cloud Text-to-Speech (optional)** for a British reading voice (WaveNet B); without it the app uses the browser's voice. In the [Google Cloud console](https://console.cloud.google.com), create a project, turn on billing, enable the **Cloud Text-to-Speech API**, then create an API key restricted to that API.

```
GOOGLE_TTS_KEY=<your key>
```

Google gives 4 million characters a month free and charges past that. On the live site, `lib/voiceAllowance.ts` counts them in a Cloudflare database and switches to the browser's voice before they run out. `npm run dev` doesn't count, so use a separate project's key there.

### Speech-to-text lab

`/dev/stt` records (or takes an audio file of) one answer, sends it to the Azure and OpenAI speech-to-text services at once, and shows what each heard and how the app would grade it, with a scoreboard that adds up every recording. Use it to compare services with your own voice and the words that have caused trouble (whereinto, estate, baptized...).

It runs on your own machine. On a deployed site it is off, because anyone could use it to spend your speech-to-text allowance; to use it from a phone, run it on your machine and connect as in [Testing on a phone](#testing-on-a-phone).

### Testing on a phone

The microphone works on `localhost` without HTTPS, but a phone needs HTTPS (iOS Safari shows no mic prompt at all over `http://192.168.x.x:3000`). Either run `npm run dev:https` and open `https://<your-laptop-ip>:3000`, accepting the certificate warning, or run `npx ngrok http 3000` and use the `https://*.ngrok-free.app` URL.

### Checks

CI runs these on every pull request; run them before opening one:

```bash
npx tsc --noEmit
npm run test:scoring
npm run test:progress
npm run test:camera
npm run test:stt
npm run test:jumpin
npm run test:guard
npm run test:report
npm run build
```

## How it works

### Speech

- **Listening:** OpenAI `gpt-transcribe` turns speech into text (`app/api/transcribe`, `lib/stt/`). After a rate limit, an error or 8 seconds (20 for the Larger Catechism, whose answers can run to minutes) the route gives up, and the app switches to typing. The hard words for a question are sent as vocabulary hints. `lib/transcriptCleanup.ts` removes phrases Whisper invents during silence ("Subtitles by the Amara.org community").
- **Reading aloud:** Google Cloud Text-to-Speech (`app/api/tts`). If Google fails or the month's free characters are used up, the app switches to the browser's voice and the session carries on.
- **Long answers:** the mic stays open for at most 2 minutes for one answer, or 4 in the Larger Catechism, not counting time paused by tapping the middle (`maxRecordingMin` in `lib/handsFreeConfig.ts`). After 1 minute a note says a tap pauses, and for the last 10 seconds a note counts down. At the limit the recording is thrown away without being sent and the question is asked again. `/api/transcribe` refuses recordings over 2 MB (4 MB for the Larger), so a long recording can't be sent another way to run up the speech-to-text bill.
- **No mic or no speech service:** if mic permission is denied, no speech service can be reached, or two attempts in a row catch nothing, the session switches to a box for typing the answer. The browser's own speech recognition is not used as a fallback, because it gets archaic words wrong.

### Grading

Grading is done by code in `lib/scoring.ts`, never by an AI model, so the same answer always gets the same grade. Each answer gets the highest grade it reaches:

| Grade | What it takes |
| --- | --- |
| **Gold** | every word of the answer, in order |
| **Silver** | the catechism's own key words, in order |
| **Bronze** | every key idea but one (or the only one, if there is just one), in any order, with accepted substitutes ("the Bible" for "the Word of God") |
| No grade | two key ideas are missing (or the only one), or a "not" or "never" was added |

Gold ignores only punctuation, spelling (honour/honor), spacing (for ever/forever), digits, hesitations and a one-letter slip in a hard word; "has" for "hath" is Silver. The numbers of the points in a numbered answer (Larger Q99 and Q151) can be said or left out.

Feedback is in fixed sentences. Silver quotes the words that differed, with their neighbours ("counsel of the will" instead of "counsel of his will"). With no grade it names the key ideas that were missing, and once 80% of them are missing (`ANSWER_AS_FEEDBACK_SHARE`) it gives the answer instead.

**The grading dictionary** (`lib/gradingDictionary.json`, and `lib/gradingDictionary-larger.json` for the Larger's 196 questions) holds the key ideas (each named so it reads after "the concept of"), required words and accepted substitutes for all 107 questions, plus lists of spellings, old word forms and hard-to-hear words that both catechisms share. The hard-to-hear list (`misheard`) also gives the suggestions on the edit screen. Edit it directly, then run `npm run test:scoring`, which checks that the catechism wording is in each answer, every substitute is accepted and no idea can be skipped. Each question has a `reviewed` flag while the dictionary is checked.

### Learning options

**Feedback:** Full, Limited or None (`lib/feedbackLevels.ts`). On screen, Full is the grade, your graded answer, a feedback message and the full answer; Limited is the grade and your graded answer; None is the grade. Out loud, Full is the grade and the feedback message, and Limited and None the grade. "Separate visual and auditory feedback" adds a second Full, Limited or None for what is said: the grade, feedback and full answer; the grade and feedback; or only the grade. The grade is always said. **Feedback review time** is how long a result stays before the next question comes: 0 to 30 seconds, or never (tap Next). **Answering:** Speak, Speak and edit, or Type, and the listening time, how long a silence ends a spoken answer. The question is always read aloud: there is no setting to turn sound off, since the volume does that. In a session, the ⋯ button shows Feedback alone, with "All options" for the rest; the Settings page shows everything. Choices saved by older versions are carried over (`normaliseSettings` in `lib/progressStore.ts`).

### Progress

Progress is kept in the browser's `localStorage` (`lib/progressStore.ts`). Each question keeps the best grade it has reached and the date of its first attempt, which ▶ on the window's page replays.

Sync is optional and off by default. A random code links devices (`lib/sync.ts`): each one encrypts its progress with the code and keeps a shared copy, holding both catechisms, in Cloudflare D1 through `/api/sync`. The code is never sent, so the server can't read the copy.

**Retry** on a result asks the question again at once. The new answer replaces the earlier one in the session (the bar at the top, the review page and session history), and both are saved to the question's progress.

**Reporting a grade.** The flag beside the ⓘ under a graded answer, on a result or on the review page, marks it without interrupting practice. The review page lists what is flagged, takes the grade it should have been, and Send emails them to support (`app/api/report`, `lib/gradeReport.ts`). Flags not sent are discarded on leaving the review page. The email holds the question, what was said or typed and both grades, which is enough to reproduce it, since grading is done by code. Cloudflare sends it (`send_email` in `wrangler.jsonc`), with no key, once the support address is a verified destination in Email Routing. It is not sent from `npm run dev` or any other host.

**Jump in** (`lib/jumpIn.ts`) says on its button what it will start and why, for example "Jump in · Q14–19, 6 to strengthen". For someone with no answers it starts at Q1–6. Otherwise it picks up a session left unfinished in the last three days, or runs the 6 questions that most need work: those with no grade or only Bronze, ones that slipped, ones not practised for two weeks, then new questions up to a session ahead of the furthest answered. The numbers to tune are at the top of that file, and `npm run test:jumpin` checks the rules.

### Install and offline

The app is a PWA: `app/manifest.ts` makes it installable (Add to Home Screen on a phone, Install in a desktop browser), and `public/sw.js` is a small hand-written service worker, registered only in production builds (`components/RegisterServiceWorker.tsx`). One visit online saves the whole app: the page, every screen's scripts (which hold the questions, the grading dictionary and the proof texts) and the images. With no connection it opens from that copy at once, and the catechism, the window, progress and typed practice all work. Pages are fetched from the network first, so a new deploy shows at once; if the network takes over 2 seconds, the saved copy opens instead.

**Offline mode** (`lib/connection.ts`). The app checks for a connection as it opens and as each practice session starts, and not in between. Without one, a bar across the top of Home says so (`components/OfflineBar.tsx`), answers are typed and the browser's voice reads aloud, because speech-to-text and the Google voice go through `/api/*`, which the worker never stores. The Answering setting is not changed, so the next session that starts with a connection goes back to it. To clear what users have saved, change `VERSION` at the top of `public/sw.js`.

To try it, run `npm run build && npm start` and open the site; `npm run dev` has no service worker. In Chrome's DevTools, Application → Manifest shows installability, and Network → Offline tests it.

## Project layout

```
app/          pages, layout, icons, manifest.ts (the web app manifest), privacy/ (the privacy policy)
app/api/      transcribe (OpenAI), report (grade reports), tts (Google voice), sync (copies for other devices),
              dev/stt (the speech-to-text lab, see above)
components/   one component per screen; HandsFreeMode.tsx is the session loop
lib/          grading, speech, silence detection, progress storage, question sets
lib/stt/      the speech-to-text services the lab compares, and the hints sent to them
lib/seed.json, lib/seed-larger.json            the 107 and 196 questions and answers
lib/scripture.json, lib/scripture-larger.json  scripture references with KJV verses, for the Catechism page
android/      the Android app: opens the site in Chrome and adds two home-screen widgets
migrations/   the Cloudflare database's tables (the reading voice's monthly count)
wrangler.jsonc  the Cloudflare setup: addresses, database, email and rate limits
public/sw.js  the service worker; public/icons/ holds the manifest's icons
scripts/      gen-icons.mjs regenerates app icons from assets/brand/icon-source.png;
              build-larger.py rebuilds lib/seed-larger.json;
              build-scripture.py rebuilds either scripture file
design/       UI redesign mockups
docs/         scope, roadmap, ideas, deployment, PR conventions
```

## Licence and content

The Westminster Shorter and Larger Catechisms (1647) are public domain. The 107 questions and answers in [`lib/seed.json`](lib/seed.json) were parsed from [thewestminsterstandard.org](https://thewestminsterstandard.org/westminster-shorter-catechism/) by script rather than typed by hand, to reduce the risk of a wrong word in the answer key. The site mixes American and British spelling; `seed.json` uses British throughout (neighbour, honour, labour, endeavour), as the 1647 text does. The Larger's 196, in [`lib/seed-larger.json`](lib/seed-larger.json), come from the [same site](https://thewestminsterstandard.org/westminster-larger-catechism/) in the same way, with its slips in wording and references corrected in `FIXES` in the two build scripts. The scripture references in [`lib/scripture.json`](lib/scripture.json) and [`lib/scripture-larger.json`](lib/scripture-larger.json) come from the same site, with verses from the King James Version (public domain).
