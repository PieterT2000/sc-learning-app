# Scope

## Aim

Help anyone memorise the Westminster Shorter Catechism word for word by reciting it aloud.

## Who it's for

Anyone learning the Westminster Shorter Catechism, on a phone or a computer. No account is needed.

## How it works

The app reads a question aloud, you answer from memory, and it shows which words you got right and which you missed.

**Hands-Free is the main experience.** You start a session, put the phone down, and the app works through the chosen questions without you touching the screen: it reads the question, listens, notices when you've finished, grades the answer and reads the result back. Answering by **Speak and edit** is the alternative for when you're at a screen and want to correct the transcript before it's graded, and **Type** answers without the microphone.

**Each answer is graded automatically** to the highest level it reaches:

- **Gold:** word for word.
- **Silver:** the key words, in order.
- **Bronze:** every key idea but one (or the only one, if there is just one), in any order, with accepted substitutes.

Each question shows its best grade still in date. Gold lasts 3 months, Silver 6 and Bronze 12; after that the grade goes, unless it is earned again. The best window ever reached is always kept, even when the window is cleared; only Reset progress deletes it.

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

Progress is stored on the device. Settings can sync it to other devices with a sync code; there is no account. A username can be added to the sync code, to join a public weekly leaderboard.

## After v1

1. Badges, then groups joined by invite code.

## Key choices

- **Cloudflare's Whisper for speech-to-text, for everyone.** Browser speech recognition gets archaic words wrong ("doth", "maketh", "continueth"), and Whisper, sent the question's answer with the recording, gets them right. OpenAI's terms need a parent's consent for under-18s; Cloudflare's set no age limit. If it is rate limited or down, the app falls back to typing, not to the browser's speech recognition.
- **Grading is done by code, not by an AI model.** The same answer always gets the same grade. Feedback is in fixed sentences.
- **No setting turns sound off.** The question is always read aloud and the grade always said; anyone who doesn't want sound turns their volume down.
- **Google WaveNet voice for reading aloud, with the browser's voice as a fallback.** Lines that never change are recorded and shipped with the app; only feedback is read live. A wrong key or exhausted quota never stops a session.
- **A web app first.** Shared by link, installed from the browser. On Android a small app, going on Google Play ([plan](play-store-plan.md)), opens the same site and adds home-screen widgets, which a web app can't have.
- **Free tiers where they last, a small paid service where they don't.** Google's WaveNet voice (4 million characters a month) and Cloudflare hosting are free. Cloudflare speech-to-text is free for about 3 hours of speech a day, then costs about $0.0005 a minute.
