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

**Groq (required).** Speech-to-text and the Easy/Medium feedback sentences both go through Groq. Get a free key at <https://console.groq.com/keys> (2,000 requests a day).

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
npm run build
```

## Testing on a phone

The microphone only works over HTTPS. A phone visiting `http://192.168.x.x:3000` gets no mic prompt at all on iOS Safari. Either:

- run `npm run dev:https` and open `https://<your-laptop-ip>:3000` on the phone, accepting the certificate warning, or
- run `npx ngrok http 3000` and use the `https://*.ngrok-free.app` URL.

## How it works

### Ways to answer

- **Hands-Free** reads the question aloud, listens, and submits your answer when you stop talking. How long a pause it allows is set under **Settings → Waiting time**: 3, 10 (default) or 30 seconds, or no limit until you tap **I'm done**. It works through the whole chosen set of questions, keeps the screen on, and has a **Next question →** button to skip the spoken feedback.
- **Speak & edit** lets you tap to speak, tap to stop, fix anything misheard in the text box, then check it. Nothing is graded until you say so.

**When the mic or Groq isn't available.** If mic permission is denied, Groq can't be reached, or two attempts in a row catch nothing, the session switches to a type-the-answer box. The question is still read aloud, and grading is the same. The app does not fall back to the browser's speech recognition, because it gets archaic words wrong.

**Silence.** Whisper sometimes invents phrases during long pauses ("Subtitles by the Amara.org community"). `lib/transcriptCleanup.ts` removes them before grading.

### Grading

You pick a mode on the Home screen. Grading is done by code in `lib/scoring.ts`, so the same answer always gets the same result.

- **Easy:** every key word (anything that isn't a small connecting word) must be there. Order and small words don't matter. You get a sentence or two on how your answer differed.
- **Medium:** every key word must be there, in the answer's order. Small words still don't matter. Also written feedback.
- **Hard:** word for word, after folding harmless spelling differences onto the answer ("for ever" and "forever", "Holy Spirit" and "Holy Ghost", "3" and "three", punctuation, capitals). You get a percentage and the missing or wrong words.

All three show the green/red word-by-word comparison. For Easy and Medium, a small Groq language model (`/api/feedback`) turns the result into natural sentences. If that call fails, a fixed template is used. The grade never depends on the model.

### Choosing questions

The **Questions** card on Home opens a picker: the whole catechism, a block of ten, one of the seven standard themes, or a narrower topic. Sets are defined in `lib/questionSets.ts`. A session covers the whole set, starting at the first question you haven't mastered.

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
