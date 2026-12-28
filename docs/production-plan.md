# Production plan

Takes the app from a test site on a borrowed setup to a public launch. Prices checked 28 December 2026, in US dollars; check them again at checkout.

## Summary

**Put the domain, hosting, sync database, support email and analytics on one Cloudflare account, and the code in a free GitHub organisation.** The only fixed cost is the domain, about $6 a year. The cost that grows with users is speech-to-text, about $16 a month for 100 regular learners.

| Order | Step | Why it is here | Cost |
| --- | --- | --- | --- |
| 1 | Name and domain | The poster, the installed app and saved progress all depend on the address | About $6 a year |
| 2 | GitHub organisation | Automatic deploys need a repo the team controls | Free |
| 3 | Hosting and automatic deploys | Ends the manual `git syncdeploy` | Free, or $5 a month if a free limit is hit |
| 4 | Launch checks and spending limits | Before strangers arrive | Free |
| 5 | Small launch | Finds problems with 20 people, not 500 | Free |
| 6 | Sync across devices | Useful, but nobody needs it on day one | Free |
| 7 | Search engines and AI answers | Being listed takes weeks, so start before the posters go out | Free |
| 8 | Wider marketing | Once steps 4 and 5 are clean | Printing only |

Steps 1 and 2 can run at the same time, and so can 6 and 7. Step 6 does not hold up step 8.

## 1. Name and domain

The app keeps the name Catechesis, at **catechesis.co.uk**. Because the name is hard to spell after hearing it once, put a QR code or link beside it wherever it appears.

- [x] Buy catechesis.co.uk
- [ ] Turn on auto-renew, in an account that John and David can both reach
- [x] Open a Cloudflare account
- [ ] Turn on two-factor sign-in for it, and make John and David both administrators
- [x] The domain is in the Cloudflare account
- [ ] Forward `support@catechesis.co.uk` to the support Gmail (Cloudflare Email Routing, free)

**Progress does not follow a change of address.** Browsers keep saved data per site, so testers start empty on the new domain. They can move it with Settings → Export or import progress. Tell them before the switch, and keep the old Vercel address up for a month with a notice.

## 2. GitHub

**A GitHub organisation is free**, with unlimited public repos and members. On a public repo, branch rules and Actions (GitHub's build and deploy runner) are free too. On a private repo, branch rules need a paid plan, so keep it public.

`main` has no protection yet, and the live site still deploys from a second copy under Damunns until step 3.

**Ownership:** the organisation owns the code, and John and David are both owners of it, so neither can be a bottleneck. Use personal GitHub accounts only, not work-managed ones.

- [x] Create the organisation: [MunnsCode](https://github.com/MunnsCode), on the Free plan
- [x] Move the repo to [MunnsCode/Catechesis](https://github.com/MunnsCode/Catechesis), with its history, pull requests and stars
- [ ] David accepts the invitation, and John makes David an owner (Organisation → People → Change role); the invitation is for an ordinary member
- [ ] Everyone updates their copy: `git remote set-url origin https://github.com/MunnsCode/Catechesis.git`
- [ ] Add a rule on `main`: pull request required, CI must pass, no force-pushes
- [ ] Require two-factor sign-in for the organisation
- [ ] Choose a licence. There is none, so nobody outside the team may legally reuse the code. MIT if reuse is welcome; otherwise leave it and say so in the README
- [x] Update the repo links in `components/PrivacyPolicy.tsx` and the docs

## 3. Hosting and automatic deploys

| | Fixed cost | Works with an organisation's repo | Domain, database and email in one place |
| --- | --- | --- | --- |
| **Cloudflare Workers** (recommended) | Free; $5 a month for higher limits | Yes | Yes |
| Vercel Hobby (today) | Free, personal or non-commercial use only | No, by its limits page | Domain only; database through partners |
| Vercel Pro | $20 a month for each developer | Yes | Domain only; database through partners |

Vercel is the least work today, but its free plan does not support repos owned by an organisation, which is what step 2 creates. Cloudflare's free plan serves the app's files without limit and allows 100,000 server requests a day.

**The work:**

- [x] Upgrade Next.js from 14 to 16 and React from 18 to 19. Next.js 14 has reached end of life, and Cloudflare's adapter no longer supports it
- [x] Add the adapter (`@opennextjs/cloudflare`) and its config, `wrangler.jsonc` and `open-next.config.ts`
- [x] On Cloudflare, read the caller's address from `CF-Connecting-IP` and count the minute limits with its rate limiter. The day limits are counted in memory, so there they barely hold; the OpenAI spend limit is the real stop
- [x] A deploy step in CI, off until the repository variable `CLOUDFLARE_DEPLOY` is `on`
- [ ] Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the repo's Actions secrets
- [x] Deploy to a test address: <https://catechesis.catechism-voice.workers.dev>. To update it by hand, run `npx opennextjs-cloudflare build` then `npx wrangler deploy`
- [ ] Add the HSTS header, which Vercel was adding
- [ ] Add the keys as Worker secrets, one at a time with `npx wrangler secret put NAME`: `OPENAI_API_KEY` and `GOOGLE_TTS_KEY`
- [x] For grade reports: turn on Email Routing for catechesis.co.uk, add the support Gmail as a destination address and click the link Cloudflare emails to it. No key is needed
- [ ] Test voice, typing, reading aloud, install and offline on a real iPhone and Android phone
- [ ] Connect catechesis.co.uk to it (Worker → Settings → Domains & Routes). The domain goes straight to Cloudflare and never to Vercel
- [ ] Change the hosting section of the privacy policy
- [ ] After the month's notice, delete the Vercel project

**Free or $5:** expect to need the $5 plan. The free plan allows 10 ms of processor time per request. On the test address, receiving a recording took 7 to 10 ms before sending it anywhere, and 78 to 146 ms on two of eight requests. Cloudflare let them all through, but it may refuse requests over the limit when the app is busy, and people would lose answers. Look at the figures again once the keys are in: Worker → Metrics, or `npx wrangler tail`.

**The pipeline**, extending `.github/workflows/ci.yml`:

1. Pull request: today's checks. A preview address to try on a phone comes later.
2. Merge to `main`: the same checks, then deploy to the live site.
3. Undo: `wrangler rollback` puts the previous version back.

The Cloudflare token lives in GitHub's secrets, limited to this one Worker. Afterwards delete the Damunns copy, the `deploy` remote, `git syncdeploy` and most of `docs/deployment.md`.

## 4. Launch checks and spending limits

**What use costs.** The average answer is 31 words, about 16 seconds with the pause at the end, so about $0.0012 at OpenAI's $0.0045 a minute. A learner doing six questions five times a week gives about 130 answers a month.

| Regular learners | Answers a month | OpenAI a month |
| --- | --- | --- |
| 20 | 2,600 | $3 |
| 100 | 13,000 | $16 |
| 500 | 65,000 | $78 |

**The Google voice is free up to about 300 regular learners.** Its 4 million free WaveNet characters a month cover roughly 40,000 answers, at about 100 characters each for the question and feedback. Google would then charge $4 per million, so the app counts the characters and switches to the browser's voice at 3.9 million. All 107 questions together are only 4,875 characters, so record them once and ship them as files: this roughly halves the use, starts faster and works offline.

- [ ] David invites John to the OpenAI organisation as a second **Owner** (Settings → People → Members). Each signs in as themselves, and both can see usage and billing and change limits. Don't share a password
- [ ] Create a project for the live app with its own key, so its spending is separate from testing
- [ ] David sets a monthly spend limit on that project with **Enforce a hard limit** turned on; without it the limit only sends alerts. Past it, OpenAI refuses requests and people type their answers until the next month. Spending can go slightly over, because enforcement lags
- [ ] Add an alert at half the limit, so there is time to raise it
- [ ] Create a Google Cloud project owned by John and David, with billing on, the Cloud Text-to-Speech API enabled, an API key restricted to that API, and a budget alert at $1. David is added as an Owner of the project and an administrator of its billing account
- [x] Stop the Google voice before its free characters run out
- [ ] Record the 107 questions as audio files
- [ ] Turn on Cloudflare Web Analytics (free, no cookies) and mention it in the privacy policy
- [ ] Finish the roadmap's v1 list: first-run screen, real phones, grading dictionary review

**Who pays:** David pays OpenAI and sets the limit; John pays him back directly.

## 5. Small launch

About 20 people from two or three churches for two weeks, including older people and at least five iPhones. Move on when:

- [ ] Most finish a first session without help
- [ ] No open bug loses progress or stops a session
- [ ] Wrong grades are rare, judged by the grade reports
- [ ] The real cost per learner is close to the table above
- [ ] Three people have agreed to be quoted

## 6. Sync across devices

**A sync code, not an account.** There is no email, password or sign-up. It is one row in Settings, "Sync across devices", and is mentioned nowhere else in the app.

### What people see

1. On the first device, tap "Turn on sync". It shows a random 16-character code in groups of four, such as `K7QM-2XHD-9RTP-W4NB`, with Copy and Share buttons and the line "Keep this code. Without it, or a device already using it, we can't get your progress back."
2. On the second device, open the same row and type or paste the code. Progress from both is merged.
3. From then on it syncs when the app opens and when a session ends. Offline, it waits for the next time.
4. While sync is on, the row shows the code, when it last synced, "Turn off on this device" and "Delete synced copy".

The code has to be entered inside the app. On an iPhone, a QR code or link would open Safari, whose saved data is separate from the app on the home screen, so the wrong copy would be synced.

| Situation | What happens |
| --- | --- |
| One device lost | Nothing is lost: the code is on the other |
| Every device lost, code saved | Enter it on a new device and everything comes back |
| Every device and the code lost | Progress is gone, and nobody can recover it |
| Someone else gets the code | They can read, change or delete that progress. It holds no name or email. Delete the synced copy and turn sync on again for a new code |
| Code mistyped | "No progress found for that code." Nothing changes |
| Reset progress, or Delete synced copy | The server's copy is deleted and sync turns off on that device. Other devices turn sync off when they next check, and keep their own progress |

### Why not email sign-in

UK data protection law gives extra protection to data that reveals religious belief, and an email address stored beside catechism progress could do that. A sync code avoids holding anyone's identity, and needs no sign-in emails. The price is that a lost code can't be recovered. Groups and leaderboards would need real accounts later, and an account could take over a synced copy.

### How it works

- **Code:** 80 random bits from `crypto.getRandomValues`, written in 32 letters and digits that leave out I, L, O and U. Case, spaces and dashes are ignored when it is typed.
- **Two values from the code**, both made on the device with the browser's Web Crypto (HKDF): the id the copy is stored under, and an AES-GCM key. The code and the key are never sent.
- **What is sent:** the output of `exportProgress()`, compressed and then encrypted. The server can't read it. Learning options stay separate on each device.
- **Table (Cloudflare D1):** `id`, `data`, `version`, `updated_at`.
- **Route (`/api/sync`):** GET, PUT and DELETE, with the id in a header so it stays out of logged addresses. It uses the same-site check and rate limit of the other routes.
- **A sync:** fetch the copy, merge it with `importProgress(file, 'merge')`, then send the result back with the version it started from. If another device wrote in between, the server answers 409, and the device fetches, merges and tries again.
- **A deleted copy stays deleted:** a device that has synced before and finds no copy turns sync off. It must not upload its own, or a reset would be undone.
- **Older app versions:** if the copy is in a format this version doesn't know, stop without writing and ask the person to reload the app.
- **Size:** 50 attempts at every question compress to about 0.2 MB. The route refuses anything over 1 MB, below D1's 2 MB row limit; over that, the device leaves out the oldest word chips from what it sends (`dropOldChips`).
- **Failure never interrupts practice.** Progress is saved on the device first, as now, and the sync row shows the error.

D1's free database holds 500 MB, about 2,500 people at that heavy use. Decide what to do with long-unused copies when it reaches 400 MB.

### To build

Needs step 3, since it uses D1.

- [ ] The table, the route and its limits
- [ ] `lib/sync.ts`: the code, encryption, and fetch, merge and send
- [ ] The Settings row, and what Reset progress does when sync is on
- [ ] `npm run test:sync`, added to CI: the code survives odd typing, encrypted data opens only with the right code, two devices writing at once lose nothing, and a deleted copy is not uploaded again
- [ ] Try it between an iPhone's home screen app and a computer, including offline
- [ ] Update the privacy policy in the same release: it says progress never leaves the device

## 7. Search engines and AI answers

The app's first screen is a few buttons, so it gives a search engine little to read. The description goes in the home page's metadata instead, with no extra pages: the title, the description shown under it in results, and structured data (schema.org) saying what the app does and that it is free.

**The limit of this:** it helps people find the app by name, or by searching for an app to memorise the catechism. It won't bring in people searching for the catechism's text, since that isn't on any page they can land on. If Search Console shows the app isn't being found, the "About Catechesis" page in [ideas.md](ideas.md) is the first thing to add.

### Search engines

- [x] A title, description and main address (canonical link)
- [x] Structured data describing the app
- [x] `robots.txt` and `sitemap.xml`, allowing everything except `/api/` and `/dev/`
- [x] A picture and text for shared links, which WhatsApp and Facebook use
- [x] A `noindex` header on every address except catechesis.co.uk. A change of domain means changing `lib/site.ts` and `next.config.js`
- [ ] Once the month's notice in step 1 ends, permanently redirect the old address to the new one
- [ ] Add the domain to [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters), and submit the sitemap to both

### AI answers (Google's AI results, ChatGPT, Claude, Perplexity)

**There is no separate trick for these.** Google says its AI results use its normal search ranking, with no special files or markup needed. The metadata above and mentions on other sites do most of the work. The rest is letting the crawlers in:

- [ ] Check the AI crawler settings in Cloudflare after adding the domain, and set Search, Agents and Training to **Allow**. Cloudflare's pages disagree about the defaults for new domains, so look rather than assume
- [x] Leave `OAI-SearchBot` unblocked in `robots.txt`. OpenAI says a site that blocks it is left out of ChatGPT's search answers
- [x] State what the app is in a plain sentence that an assistant can quote: "Catechesis is a free web app that listens to you recite the Westminster Shorter Catechism and shows which words you missed."
- [ ] Get mentioned elsewhere: church websites, Reformed blogs, and lists of catechism resources. This helps ordinary search too, and is part of step 8

Allowing AI training is a choice. The catechism is public domain and the aim is to be known, so allow it. Skip `llms.txt`, a file meant to describe a site to AI tools: Google ignores it.

### What to expect

- Searching the app's name should find it within a few weeks of the sitemap being submitted.
- "Westminster Shorter Catechism" alone will be hard to rank for, because long-established sites hold it. Aim for searches about memorising, reciting and practising.
- A `.co.uk` address is treated by Google as aimed at the UK, so expect less from American searches.

**Check once a month:** which searches bring people in Search Console, and what ChatGPT, Claude, Perplexity and Google say to "What is a good app for memorising the Westminster Shorter Catechism?"

## 8. Marketing

**What sets it apart:** you say the answer aloud, and it tells you which words you missed. The App Store listings found for the Shorter Catechism offer flashcards, read-aloud audio or songs; none mentions listening to the learner. Android was not checked.

### Who to reach, in order

1. **Ministers and elders** in Presbyterian and Reformed churches. One yes reaches a whole congregation.
2. **Parents teaching the catechism at home**, including home educators.
3. **Adults learning alone**, in the car or on a walk.
4. **Theological students and ordination candidates**, who may be examined on it.

Address parents, not children. A child's recorded voice goes to OpenAI, so the wording should say an adult sets it up. Read the ICO's Children's Code before advertising to children.

### Wording

- **Line:** Learn the Shorter Catechism by heart, out loud.
- **One sentence:** It asks the question, you say the answer, and it shows you the words you missed.
- **Reassurance:** Free. No sign-up. Nothing to install.
- **Avoid:** "AI-powered". People will worry about AI teaching doctrine. If asked: "AI turns your speech into text. Fixed rules grade it against the 1647 wording."

### Poster (A4) and flyer (A6), same design

> **What is the chief end of man?**
>
> Say it. Don't just read it.
>
> Learn all 107 answers of the Westminster Shorter Catechism by heart, out loud.
>
> [large QR code]
> **catechesis.co.uk**
>
> Free. No sign-up. Works on any phone.

Use the app's rose window as the picture, half its panes coloured in. Keep the QR code at least 3 cm wide on the flyer and 6 cm on the poster, and test a printed copy. Give each its own link ending (`/?from=poster`, `/?from=flyer`) to see which works. Make it in Canva's free plan.

### Video (30 seconds, upright, with subtitles)

| Time | Picture | Sound |
| --- | --- | --- |
| 0–3 s | Phone on a kitchen worktop, someone washing up | App: "What is the chief end of man?" |
| 3–10 s | They answer without touching the phone | "Man's chief end is to glorify God, and to enjoy him for ever." |
| 10–14 s | Gold medal; a pane of the window lights up | App: "Gold." |
| 14–21 s | Someone on a walk misses a word, and the screen shows which | A harder question and a near miss |
| 21–26 s | The window filling with colour | "All 107 answers. Out loud. By heart." |
| 26–30 s | Address and QR code | "Free, at catechesis.co.uk" |

Film a real session on a real phone. An honest near miss is more convincing than a perfect run.

### Where to share

| Where | How |
| --- | --- |
| Your own churches | A two-minute demonstration after a service, with flyers at the door |
| Other ministers | A personal message from someone they know, with the video |
| Church bulletins and denominational magazines | The one-sentence version with the QR code |
| Home education groups | A parent's own post, after asking the group's admin |
| Reddit: r/Reformed, r/Presbyterian | One honest "we made this" post, after reading each group's self-promotion rules |
| YouTube Shorts, Instagram, Facebook | The video, then short clips of single questions |
| Reformed podcasts and blogs | Offer a demonstration once there are quotes from step 5 |

Skip paid adverts until people who arrive for free are coming back.

**Message to a minister:**

> Hi [name], a few of us have made a free web app for learning the Shorter Catechism. It asks the question aloud, you say the answer, and it shows which words you missed. There's no sign-up and nothing to buy. Would you try it for five minutes and tell me whether it would be useful in your congregation? [link]

**A simple campaign:** "A question a week", two years for all 107, with the week's question in the bulletin.

**What to measure:** people who come back in their second week. Visitor counts mostly show that a poster was seen.

## Decisions

- **Ownership:** John and David own the GitHub organisation, Cloudflare and OpenAI accounts.
- **Speech-to-text:** David pays and sets the limit; John pays him back.
- **Sync:** a sync code, with no accounts.
- **Name and domain:** Catechesis, at catechesis.co.uk.

## Sources

- Hosting: [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [OpenNext for Cloudflare](https://opennext.js.org/cloudflare), [Vercel limits](https://vercel.com/docs/limits), [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel terms](https://vercel.com/legal/terms)
- GitHub: [plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [transferring a repo](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)
- Domains: [Porkbun prices](https://porkbun.com/products/domains), [Cloudflare Registrar](https://developers.cloudflare.com/registrar/faq/)
- Email: [Cloudflare Email Service](https://developers.cloudflare.com/email-service/platform/pricing/)
- Speech: [gpt-transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe), [OpenAI members and roles](https://help.openai.com/en/articles/4936812-managing-members-in-an-api-organization), [OpenAI spend limits](https://developers.openai.com/api/docs/guides/spend-limits)
- Search and AI: [Google on AI features](https://developers.google.com/search/docs/appearance/ai-features), [OpenAI's crawlers](https://developers.openai.com/api/docs/bots), [Cloudflare's AI crawler settings](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/)
- Data protection: [ICO on special category data](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-is-special-category-data/)
- Other apps: [Westminster Shorter](https://apps.apple.com/app/id1443680325), [Catechism for Life](https://apps.apple.com/us/app/catechism-for-life/id6739330892), [WSCinME](https://apps.apple.com/us/app/id6443509353), [catechism.app](https://apps.apple.com/us/app/catechism-app/id359009311)
