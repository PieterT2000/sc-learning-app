# Catechism Voice

**Live:** <https://sc-learning-app.vercel.app/>

A voice-first web app for memorizing the **Westminster Shorter Catechism** (107
Q&As, public domain, 1647). The app speaks a question aloud, you answer from
memory, and you get back a **word-by-word colour-coded diff** of exactly what you
got right and what you missed — a mirror, not a scorecard.

Existing catechism apps are digital flashcards: read a question, tap to reveal.
But *catechesis* means "to teach by sounding down" — it was an oral tradition for
1,500+ years before it was ever put on a card. This project brings that back:
true hands-free recitation you can do while walking, doing dishes, or commuting.

Three ideas no existing app combines:

1. **Voice-first** — the app speaks the question (TTS), you speak the answer (STT).
2. **Visual diff feedback** — word-level green/red diff, not pass/fail.
3. **Formation over gamification** — the point is growing deeper into the
   content, not a leaderboard.

See [`docs/design.md`](docs/design.md) for the full design,
[`docs/wireframe.html`](docs/wireframe.html) for the interactive wireframe of the
Home → Listening → Diff flow, and [`docs/production-roadmap.md`](docs/production-roadmap.md)
for the plan to take this to production.

## Status

Deployed to Vercel (link above); auto-deploys on merge to `main`. The core loop —
record → transcribe → diff → score — works end-to-end on real phones, in automatic
Bronze / Silver / Gold grading, with hands-free sessions, question selection, and a
type-the-answer fallback when the mic or Groq is unavailable. Still to do:
the **PWA shell** (installable / offline), and **Supabase persistence +
anonymous-first auth** for cross-device sync. Tracked in
[`docs/production-roadmap.md`](docs/production-roadmap.md).

## Quickstart

```bash
npm install
cp .env.example .env.local   # then add your keys (below)
npm run dev                  # http://localhost:3000
```

`getUserMedia` (microphone) works on `localhost` without HTTPS, so this runs out
of the box. Testing on a physical phone needs a secure context — see
[Testing on a phone](#testing-on-a-physical-phone).

### Keys

**Groq (required for scoring)** — the STT and the feedback phrasing
both go through Groq. Get a free key at <https://console.groq.com/keys> (free
tier: 2,000 requests/day).

```
GROQ_API_KEY=gsk_...
```

**Azure AI Speech (optional — nicer TTS voice)** — without it, the app speaks
with the browser's built-in voice. With it, a smooth `en-GB` neural voice:

1. In the [Azure portal](https://portal.azure.com), create a **Speech** resource
   on the **F0 / free** tier (500,000 characters/month, no expiry).
2. From **Keys and Endpoint**, copy a key and the region/location.
3. Add to `.env.local`:

   ```
   AZURE_SPEECH_KEY=<your key>
   AZURE_SPEECH_REGION=uksouth          # or AZURE_SPEECH_ENDPOINT=<the endpoint URL>
   AZURE_SPEECH_VOICE=en-GB-OllieMultilingualNeural   # optional
   AZURE_SPEECH_RATE_BOOST=25           # optional; % points added to the speaking rate
   ```

`/api/tts` renders speech server-side and returns MP3; `lib/tts.ts` plays it and
**falls back to `speechSynthesis` on any error**, so a wrong key or an exhausted
quota just reverts to the browser voice — it never breaks a session.

### Running the checks

```bash
npm run test:scoring
npm run test:progress
```

## Testing on a physical phone

**`getUserMedia` requires a secure context.** A phone hitting your laptop's IP
over plain `http://192.168.x.x:3000` fails silently — no mic prompt at all on
iOS Safari. Two options:

**A — Next.js experimental HTTPS (self-signed cert):**
```bash
npm run dev:https
```
Visit `https://<your-laptop-ip>:3000` on the phone and tap through the cert
warning ("Advanced" → "Proceed").

**B — ngrok (if the cert prompt gives iOS trouble):**
```bash
npx ngrok http 3000
```
Use the `https://*.ngrok-free.app` URL on the phone.

## How it works

### Ways to answer

- **Speak & edit** — tap to speak, tap to stop, fix anything that was misheard in
  the text box, then check it. Pause as long as you like; nothing is scored or
  advanced until you say so.
- **Hands-Free** — reads the question aloud (Azure `en-GB` neural voice via
  `/api/tts`, browser `speechSynthesis` fallback), listens, and auto-detects when
  you've stopped talking to submit for scoring. How long a pause it allows is set
  under **Settings → Waiting time**: 3, 10 (default) or 30 seconds, or wait
  forever until you tap **I'm done**. Loops through the whole chosen
  question set with no taps and no need to look at the screen. Holds a **screen
  wake lock** so a slow recitation isn't cut off by the display sleeping; a
  **Next question →** button skips the spoken feedback.

  **Fallbacks.** If the mic is denied, or `/api/transcribe` (Groq) is
  unreachable, or two attempts in a row catch nothing, the session drops to a
  **type-the-answer** box for that question (or the rest of the session) — the
  question is still read aloud and the diff/scoring are identical. A hung
  `speechSynthesis` can't stall the loop (there's a watchdog). We deliberately
  do *not* auto-switch to the browser's `SpeechRecognition` for scoring — it's
  poor on archaic vocabulary, which is the whole reason Groq was chosen.

  **Silence.** Whisper invents stock subtitle phrases in long pauses
  ("Subtitles by the Amara.org community"); `lib/transcriptCleanup.ts` removes
  them before scoring.

### Grading

There's no difficulty to choose. Every answer is marked with the highest grade it
reaches, by a deterministic grader (`lib/scoring.ts`):

| Grade | | What it takes |
| --- | --- | --- |
| **Gold** | "Word perfect" | every word of the answer, in order |
| **Silver** | "Almost there" | the catechism's own key words, in order |
| **Bronze** | "Getting there" | every key idea, in any order, accepted substitutes allowed ("the Bible" for "the Word of God") |
| *No grade* (dark grey) | | a key idea is missing, or a "not" / "never" was added |

Gold is strict: "has" for "hath" or "Holy Spirit" for "Holy Ghost" is Silver.
It ignores only punctuation, spelling (honour/honor), spacing (for ever/forever),
digits, hesitations and a one-letter slip in a hard word.

**The grading dictionary** (`lib/gradingDictionary.json`) holds, for all 107
questions, the key ideas, the words each needs, and the substitutes Bronze
accepts, plus global lists of spellings, old word forms and hard-to-hear words.
It is **under review** (each question has a `reviewed` flag): edit it directly and run `npm run test:scoring`, which
checks that the catechism wording is in each answer, every substitute is
accepted and no idea can be skipped.

Old and unusual words get extra help: they are sent to Whisper as vocabulary
hints for that question, and a one-letter slip in one is forgiven. Feedback is
templated from the grader's own facts; only for a "no grade" answer is a small
Groq LLM (`/api/feedback`) asked to phrase it, with the template as fallback.
The grade never depends on a model.

### Choosing what a session covers

The **QUESTIONS** card on Home opens a picker (`components/QuestionSetPicker.tsx`):
the whole catechism, a block of ten, one of the seven standard WSC themes, or a
finer topic. Sets are contiguous id ranges in `lib/questionSets.ts`; the choice
is remembered in `localStorage`. A session runs the **whole** chosen set —
there's no fixed length — starting at the first question without a grade (or, once
all have one, the first below Gold), so you resume roughly where you left off.

### Progress and session summary

Each question keeps the **best grade** it has been answered to. A weaker attempt
later doesn't take that away, but is flagged with a dot. A progress bar with one
segment per question shows the marks on Home and during a session;
**All questions ›** opens a grid of all 107 by section, where each question shows
its answer and history, and a section can be picked to practise. Progress from
earlier builds is carried over as Bronze (or no grade).

A session ends on a **summary**: how many answers reached each grade, the answers
weakest first, each expandable to the word comparison, and a button to practise
the ungraded ones. It also appears after an early exit, if anything was answered.

### Feedback level

What the app says out loud after each attempt is set on the **Settings** screen
(⚙ from Home) — Brief / Full / Say answer / Full + answer (`lib/feedbackLevels.ts`).

## Project layout

```
app/
  page.tsx                     — view switcher (Home, the two session screens, summary, progress, settings, picker)
  layout.tsx                   — root layout; loads Noto Serif via next/font
  globals.css                  — @tailwind layers
  icon.png / apple-icon.png    — app icon / favicon (generated; see scripts/gen-icons.mjs)
  api/transcribe/route.ts      — proxies audio to Groq Whisper large-v3
  api/feedback/route.ts        — phrases the graded result via a Groq LLM
  api/tts/route.ts             — renders speech with Azure AI Speech (optional; en-GB neural voice)
components/
  HomeScreen.tsx               — mode, answer style and question-set choice, progress
  QuestionSetPicker.tsx        — full-screen menu for choosing the question set
  SettingsScreen.tsx           — waiting time and feedback level (reached via ⚙ from Home)
  HandsFreeMode.tsx            — speak → listen → silence → score → read result aloud → loop
  ReviewMode.tsx               — Speak & edit: record → edit the text → check
  DiffResult.tsx               — mode-aware result display (score+diff, or prose+diff)
  SessionSummary.tsx           — end-of-session review
  ProgressScreen.tsx           — grid of all 107 marks and question detail
  QuestionBar.tsx              — progress bar with one segment per question
  markStyles.ts                — the grey / bronze / silver / gold colours
lib/
  scoring.ts                   — grades an answer Bronze/Silver/Gold (deterministic)
  scoringConfig.ts             — skipped words, negations, fillers, list cap, LLM model
  gradingDictionary.json       — key ideas and substitutes for all 107 questions
  scoring.selftest.ts          — `npm run test:scoring` checks for the grader
  progress.selftest.ts         — `npm run test:progress` checks for question marks and migration
  useSessionLog.ts             — collects a session's answers and records them
  feedbackLevels.ts            — the four spoken feedback levels
  questionSets.ts              — named question collections (number ranges + WSC themes)
  wordDiff.ts                  — word-level diff-match-patch wrapper
  feedbackClient.ts            — calls /api/feedback, falls back to the template
  audioFormat.ts               — cross-browser MediaRecorder mime-type detection
  transcribeAudio.ts           — client for the /api/transcribe route
  tts.ts                       — speaks text: Azure /api/tts first, browser speechSynthesis fallback
  voiceActivity.ts             — Web Audio amplitude monitor (silence detection)
  transcriptCleanup.ts         — drops Whisper's silence hallucinations
  resultSpeech.ts              — what to say out loud about a scored answer
  useWakeLock.ts               — keeps the screen on during a session
  handsFreeConfig.ts           — waiting-time options and silence-detection thresholds
  progressStore.ts             — localStorage progress + settings
  seed.json                    — all 107 WSC questions (public domain, 1647)
assets/brand/
  icon-source.jpg              — full-res app icon; `node scripts/gen-icons.mjs` regenerates app/*.png
docs/
  design.md                    — full design: problem, premises, architecture, data model, modes
  production-roadmap.md         — phased plan from here to a deployed v1
  wireframe.html                — interactive wireframe of the three-screen core flow
tools/
  groq-speech-test/            — standalone Bun page that validated Groq Whisper on archaic English
```

## Known gaps

- No persistence beyond `localStorage`; no accounts or cross-device sync (Phase 2).
- No PWA / offline handling yet (Phase 1). Groq/mic failures fall back to typing.
- `lib/gradingDictionary.json` (not yet reviewed) and the silence
  thresholds in `lib/handsFreeConfig.ts` are hand-picked starting points, not
  tuned against real recitations.
- The design doc's "Learning" mode (whispered prompts on a stall) and the "Why
  This Matters" reflections are not built yet.
- Streaks and badges are not shown. Streaks are still recorded in
  `localStorage`, ready for when they're built properly.

## The Groq speech test

[`tools/groq-speech-test/`](tools/groq-speech-test/) is a single-page harness
that predates the app. It records real recitations of WSC answers, sends them to
Groq with and without the archaic-vocabulary prompt, and shows the transcript
plus round-trip latency — the evidence behind the premise that Groq Whisper
Large v3 is accurate enough on archaic English.

```bash
cd tools/groq-speech-test
GROQ_API_KEY=gsk_... bun run server.js   # http://localhost:3847
```

Requires [Bun](https://bun.sh).

## License / content

The Westminster Shorter Catechism text (1647) is public domain. The 107 Q&As in
[`lib/seed.json`](lib/seed.json) were parsed programmatically from
[thewestminsterstandard.org](https://thewestminsterstandard.org/westminster-shorter-catechism/)
rather than transcribed by hand, to minimize the risk of a wrong word in the
answer key.
