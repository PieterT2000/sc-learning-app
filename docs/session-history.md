# Session history

Every session is saved on the device (`lib/sessionStore.ts`) and listed in Settings → Session history. A session runs from a Start until the user goes back to Home. Retry and Next on the review page carry on the same session as a new run, so a session that began on one commandment and went on through several is one record that shows how it started and each time Next was tapped.

## What is saved

For each session:

- **Where it started:** Jump in, Categories, the Catechism page, the window, or Practise this session again in session history (with the session it re-ran)
- **When it started and ended.** A session with no end time was cut off by the app closing.
- **Each run:**
  - how it began: the first Start, Retry silver and below, Retry ungraded, or Next
  - its title, and the questions it was set, in the order asked
  - when it started and ended, and whether it reached every question
  - whether hands-free (the countdown) and Edit text before submitting were on
  - **every event, in order, with its time:**
    - an answer and its grade, and whether it was typed or edited in the text box
    - a skip
    - a restart
    - a retry (Retry on a result), whose next answer replaces the earlier one in the session
    - a recording stopped at the time limit (2 minutes, or 4 in the Larger) and thrown away
    - Next tapped on a result, before the countdown or reading aloud ended

Each answer in a question's answer history also keeps the id of the session it was given in. Answers from before session history have none, and no session is guessed for them.

## User stories

The page shows the list and links (stories 1–6 and 20–24). The others can be answered from the saved data, and are for later.

**Looking back**

1. What did I just practise? Show the title, when, how long it took and the medals.
2. What did I practise today, yesterday and this week?
3. Which questions did a session cover, and what grade did each one get?
4. Which questions did I skip or restart, and which did the session never reach?
5. Did I finish the session or end it early?
6. Where did I start the session from?

**Getting a whole area right in one go**

7. Have I ever answered a whole category, section or division in one go at Bronze or above? At Silver or above? All Gold? "In one go" means one run that covers the whole area, where the answer that counts for each question (its latest, after any Retry on a result) is at or above the level. A restart doesn't spoil it, but is counted.
8. When did I first do that, and how many sessions on that area came before it?
9. Did I get there in one go, or by building up through Retry on the review page?
10. For one question, how many sessions did it take to reach Gold?

**Habits**

11. Which area or question do I practise most?
12. How often do I tap Next on the review page to go on?
13. How often do I tap Retry silver and below, and how often Retry ungraded?
14. How often do I tap Next during a session instead of waiting for the countdown?
15. How often do I skip a question or restart one?
16. How often do I end a session early?
17. How long are my sessions, and how many answers do I give in each?
18. Do I keep going over one area until it's right, or move on through the catechism?
19. Did I type the answer or speak it, and was hands-free on?

**Getting around**

20. From a session, open its areas on the Categories page.
21. From a session, open each of its questions on the Catechism page.
22. From a question's answer history, open the session each answer was given in.
23. View session on an answer in a question's answer history opens that session.
24. Reset progress clears session history as well.
25. Practise this session again: it starts the same way the original started (its first run's questions), without its skips or Nexts.

## Later

- The stats in stories 7–19 on a page of their own.
- Syncing session history across devices with a sync code (see the [production plan](production-plan.md#6-sync-across-devices)). Until then it stays on the device, unless exported to a file.
