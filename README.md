# Catechism Voice

**Live:** <https://sc-learning-app.vercel.app/>

A web app for memorising the **Westminster Shorter Catechism** by reciting it aloud. The app reads a question, you answer from memory, and it shows a word-by-word comparison of what you got right and what you missed. Hands-Free mode runs a whole session without touching the screen, so you can practise while walking, driving or doing chores.

- [docs/scope.md](docs/scope.md): the aim, what's in v1, what comes after
- [docs/roadmap.md](docs/roadmap.md): open work
- [docs/ideas.md](docs/ideas.md): possible features not yet planned
- [docs/deployment.md](docs/deployment.md): how the live site is deployed

## Quickstart

```bash
npm install
cp .env.example .env.local   # then add your keys (below)
npm run dev                  # http://localhost:3000
```

The microphone works on `localhost` without HTTPS. A physical phone needs HTTPS; see [Testing on a phone](#testing-on-a-phone).

### Keys

**Groq (required).** Speech-to-text and some feedback sentences go through Groq. Get a free key at <https://console.groq.com/keys> (2,000 requests a day).

```
GROQ_API_KEY=gsk_...
```

**Azure AI Speech (optional).** Without it, the app reads aloud with the browser's built-in voice. With it, it uses an `en-GB` neural voice.

1. In the [Azure portal](https://portal.azure.com), create a **Speech** resource on the **F0 / free** tier (500,000 characters a month).
2. From **Keys and Endpoint**, copy a key and the region.
3. Add them to `.env.local`:

   ```
   AZURE_SPEECH_KEY=<your key>
   AZURE_SPEECH_REGION=uksouth          # or AZURE_SPEECH_ENDPOINT=<the endpoint URL>
   AZURE_SPEECH_VOICE=en-GB-SoniaNeural # optional
   AZURE_SPEECH_RATE_BOOST=18           # optional; percentage points added to the speaking rate
   ```

If Azure fails for any reason (wrong key, quota used up), the app switches to the browser's voice and the session carries on.

### Checks

CI runs these on every pull request:

```bash
npx tsc --noEmit
npm run test:scoring
npm run test:progress
npm run build
```

## Testing on a phone

The microphone only works over HTTPS. A phone visiting `http://192.168.x.x:3000` gets no mic prompt at all on iOS Safari. Either:

- run `npm run dev:https` and open `https://<your-laptop-ip>:3000` on the phone, accepting the certificate warning, or
- run `npx ngrok http 3000` and use the `https://*.ngrok-free.app` URL.

## How it works

### Ways to answer

- **Hands-Free** reads the question aloud, listens, and submits your answer when you stop talking, or when you say “done” and pause. You can also say “skip” (next question), “restart” (erase the answer and ask again) or “end session”, and each has a button on the listening screen; turn voice commands off under **Settings**. How long a pause it allows is set under **Settings → Waiting time**: 3, 10 (default) or 30 seconds, or no limit until you say or tap **Done**. It works through the whole chosen set of questions, keeps the screen on, and has a **Next question →** button to skip the spoken feedback.
- **Speak & edit** lets you tap to speak, tap to stop, fix anything misheard in the text box, then check it. Nothing is graded until you say so.

**When the mic or Groq isn't available.** If mic permission is denied, Groq can't be reached, or two attempts in a row catch nothing, the session switches to a type-the-answer box. The question is still read aloud, and grading is the same. The app does not fall back to the browser's speech recognition, because it gets archaic words wrong.

**Silence.** Whisper sometimes invents phrases during long pauses ("Subtitles by the Amara.org community"). `lib/transcriptCleanup.ts` removes them before grading.

### Grading

There's no difficulty to choose. Each answer gets the highest grade it reaches. Grading is done by code in `lib/scoring.ts`, so the same answer always gets the same result.

| Grade | | What it takes |
| --- | --- | --- |
| **Gold** | "Word perfect" | every word of the answer, in order |
| **Silver** | "Almost there" | the catechism's own key words, in order |
| **Bronze** | "Getting there" | every key idea, in any order, with accepted substitutes ("the Bible" for "the Word of God") |
| No grade | | a key idea is missing, or a "not" or "never" was added |

Gold is strict: "has" for "hath" or "Holy Spirit" for "Holy Ghost" is Silver. It ignores only punctuation, spelling (honour/honor), spacing (for ever/forever), digits, hesitations and a one-letter slip in a hard word.

Every answer shows the green/red word-by-word comparison. Feedback is built from the grader's own result. Only for an answer with no grade does a small Groq language model (`/api/feedback`) phrase what to fix, with a fixed template if that call fails. The grade never depends on the model.

**The grading dictionary** (`lib/gradingDictionary.json`) holds, for all 107 questions, the key ideas, the words each needs, and the substitutes Bronze accepts, plus shared lists of spellings, old word forms and hard-to-hear words. It is still being reviewed (each question has a `reviewed` flag). Edit it directly, then run `npm run test:scoring`, which checks that the catechism wording is in each answer, every substitute is accepted and no idea can be skipped. The hard words for a question are also sent to Whisper as vocabulary hints.

### Choosing questions

The **Questions** card on Home opens a picker: the whole catechism, a block of ten, one of the seven standard themes, or a narrower topic. Sets are defined in `lib/questionSets.ts`. A session covers the whole set, starting at the first question without a grade (or, once all have one, the first below Gold).

### Progress

Each question keeps the best grade it has reached. A weaker attempt later doesn't take that away, but is marked with a dot. A bar with one segment per question shows progress on Home and during a session, and **All questions ›** opens a grid of all 107 by section, with each question's answer and history.

A session ends with a summary: how many answers reached each grade, the answers weakest first (each opens to the word comparison), and a button to practise the ones with no grade.

### Spoken feedback

What the app says after each answer is set under **Settings**: Brief, Full, Say answer, or Full + answer (`lib/feedbackLevels.ts`).

## Project layout

```
app/          pages, layout, icons
app/api/      transcribe (Groq Whisper), feedback (Groq language model), tts (Azure Speech)
components/   one component per screen; HandsFreeMode.tsx is the Hands-Free session loop
lib/          grading, speech, silence detection, progress storage, question sets
lib/seed.json all 107 questions and answers
scripts/      gen-icons.mjs regenerates app icons from assets/brand/icon-source.jpg
docs/         scope, roadmap, deployment, ideas
```

## Licence and content

The Westminster Shorter Catechism (1647) is public domain. The 107 questions and answers in [`lib/seed.json`](lib/seed.json) were parsed from [thewestminsterstandard.org](https://thewestminsterstandard.org/westminster-shorter-catechism/) by script rather than typed by hand, to reduce the risk of a wrong word in the answer key.
