# Scope

## Aim

Help anyone memorise the Westminster Shorter Catechism word for word by reciting it aloud.

## Who it's for

Anyone learning the Westminster Shorter Catechism, on a phone or a computer, with or without an account.

## How it works

The app reads a question aloud, you answer from memory, and it shows which words you got right and which you missed.

**Hands-Free is the main experience.** You start a session, put the phone down, and the app works through the chosen questions without you touching the screen: it reads the question, listens, notices when you've finished, grades the answer and reads the result back. Answering by **Speak and edit** is the alternative for when you're at a screen and want to correct the transcript before it's graded, and **Type** answers without the microphone.

**Each answer is graded automatically** to the highest level it reaches:

- **Gold:** word for word.
- **Silver:** the key words, in order.
- **Bronze:** every key idea but one (or the only one, if there is just one), in any order, with accepted substitutes.

Each question keeps the best grade it has reached.

## In v1

- Hands-Free sessions, with the option to edit the transcript before grading
- Gold, Silver and Bronze grading, with a word-by-word comparison
- Progress for every question, and a summary at the end of each session
- Choosing which questions a session covers (all, divisions, sections), or Jump in, which recommends where to start from past sessions and gaps in what's known
- Spoken feedback after each answer, at a level you choose
- Typing the answer instead, when the mic or speech-to-text isn't available
- Installable on a phone home screen (PWA)
- Offline mode: everything but voice recognition works without a connection, with the whole catechism on the device
- A privacy policy
- A first-run screen explaining how it works
- Counting usage and errors, to stay within the free tiers

Progress is stored on the device only.

## After v1

1. Accounts and syncing across devices. You can still use the app without signing in, and signing in moves your progress to your account.
2. Streaks, badges, groups and leaderboards, built on top of accounts.

## Key choices

- **OpenAI `gpt-transcribe` for speech-to-text, with Groq Whisper large-v3 behind it.** Browser speech recognition gets archaic words wrong ("doth", "maketh", "continueth"), and Whisper with a list of archaic words in the request gets them right. If one service is rate limited or down, the next is tried; if none answers, the app falls back to typing, not to the browser's speech recognition.
- **Grading is done by code, not by an AI model.** The same answer always gets the same grade. Feedback is in fixed sentences. A Groq language model can phrase the feedback for an answer with no grade, but is switched off while testers try the fixed wording.
- **No setting turns sound off.** The question is always read aloud and the grade always said; anyone who doesn't want sound turns their volume down.
- **Azure neural voice for reading aloud, with the browser's voice as a fallback.** A wrong key or exhausted quota never stops a session.
- **A web app, not an app-store app.** Shared by link, installed from the browser. On Android a small app, shared as a file, opens the same site and adds home-screen widgets, which a web app can't have.
- **Free tiers where they last, a small paid service where they don't.** Azure Speech F0 (500,000 characters a month) and Vercel are free. Groq's free plan is too small to rely on (about 100 requests a day for each speech model), so OpenAI speech-to-text, at about $0.0045 a minute of speech, takes the answers.
