# Fisher's Catechism: scope

Fisher's Catechism (James Fisher and Ebenezer Erskine, 1753) explains the Shorter Catechism by asking smaller questions about each answer. For "Justification is an act of God's free grace", it asks "Why is justification called an act?", then "What is the pardon of sin?", and so on through the answer.

## The idea: tap the words you want explained

Fisher is reached through the answer itself. On the Catechism page, the phrases of an open answer have a faint dotted underline. Tap one, and Fisher's questions about those words appear below, where the scripture references were.

> **33.** What is justification?
>
> Justification is an act of God's free grace, wherein he **[pardoneth all our sins]**, and accepteth us as righteous in his sight, only for the righteousness of Christ imputed to us, and received by faith alone.
>
> *Fisher's Catechism on pardoneth all our sins*
>
> ▸ What is the pardon of sin?
> ▸ What is it in sin that pardon removes?
> ▸ Can the guilt of sin ever recur upon a pardoned person?
> ▸ …
>
> All 66 of Fisher's questions on this answer

- The tapped phrase stays highlighted in the answer. Tapping it again brings the scripture references back.
- Fisher's questions are listed closed; tapping one opens its answer. Half of his answers are under 30 words, so an open one is usually a few lines.
- "All 66 of Fisher's questions on this answer" lists everything in Fisher's order, including the questions that belong to no phrase, such as his opening questions on whether God exists (Q4).
- Under the scripture references, "Read Fisher's Catechism on this" opens the same full list. It is there for every question he explains, including those whose phrases haven't been matched yet.
- There is no new page, tab, Home link or setting. Someone who never taps a phrase sees the page as before, apart from the underlines and that link.

It suits memorising because it breaks the answer into its phrases and gives the meaning of each one.

## In scope

1. `lib/fishersCatechism.json`: Fisher's questions and answers for each catechism question, built by `scripts/build-fisher.py`, as `lib/scripture.json` is.
2. `lib/fisherPhrases.json`: for each catechism question, its phrases and the numbers of Fisher's questions that explain each one. Edited by hand, with a `reviewed` flag as in the grading dictionary.
3. The underlined phrases and the list of explanations in `components/CatechismScreen.tsx`.
4. A check, run in CI, that every phrase appears word for word in its answer in `lib/seed.json` and every Fisher number exists.
5. Saving the text for offline use, in `components/RegisterServiceWorker.tsx`.
6. A credit in the README's "Licence and content".

## Out of scope

- Reciting, grading, medals, progress or reading aloud for Fisher's questions. He is for reference only.
- Anything during a practice session.
- Searching Fisher's text. The page's search stays on the catechism.
- Writing out the verses Fisher cites. His text already quotes many of them.

## Later, if it proves useful

On a question's answer history, link a phrase someone keeps missing to Fisher on that phrase. The phrase list built here is what it would need.

## The source text

Monergism has the whole work as a [Word file](https://www.monergism.com/thethreshold/sdg/fisher/Fisher's%20Catechism.docx). A trial script split it into numbered questions and answers.

| | |
| --- | --- |
| Size | 3,831 questions and 1 MB of text (about 320 KB compressed; the scripture references are 33 KB) |
| Questions for each catechism question | about 34 typically, and 170 for Q4 |
| Not explained separately | the ten questions that only recite a commandment (45, 49, 53, 57, 63, 67, 70, 73, 76, 79), and Q43, which he takes together with Q44. These show no underlines and no link. |
| Clean-up | the build script removes the page headings mixed into the text and corrects its misprints; `npm run test:fisher` checks that nothing is merged or missing |

The 1753 work is in the public domain. The file carries no copyright notice; Monergism's terms for reusing its copy are still to be checked. Its spelling is modernised ("has" for "hath"), so the catechism wording always comes from `lib/seed.json`, never from this file.

## The main work: matching phrases to questions

The code is small. Most of the effort is deciding which of Fisher's questions explain which phrase. In print, Fisher put the catechism's words in brackets where he turns to them, and the Word file keeps about 400 of these as italics, which `scripts/build-fisher.py --italics` lists. They mark where many phrases begin, but not all, so each question needs checking by a person. It can ship in parts: a catechism question with no phrases listed shows no underlines. Q1–38 are drafted, with `reviewed` still false.

## Risks

- **Tapping the answer already hides it.** The open question works as a flash card: a tap on the text hides the answer. Phrases would take over most of the answer's area, leaving the question, the references and the Hide answer button for hiding. This needs trying on a phone.
- **Offline size.** Adding 320 KB makes the first visit's download much larger. It is fetched when first asked for, and saved for offline use only after the rest of the app has been.
- **Doctrine.** Fisher argues positions beyond the catechism, on church government for example. Showing his name on every explanation makes clear whose words they are.

## Still to do

1. Check the phrases for Q1–38 and set `reviewed`.
2. Match the phrases for Q39–107.
