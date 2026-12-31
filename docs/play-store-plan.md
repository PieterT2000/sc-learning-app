# Play Store plan

Puts the Android app ([android/README.md](../android/README.md)) on Google Play. Google's rules were checked on 29 December 2026; the pages are linked at the end.

## Summary

**The app itself is nearly ready. Most of the work is the developer account, the forms and a two-week test with 12 people.** It costs $25 once. Allow at least a month: 14 days of testing, up to a week or so for Google to approve production access, and time for identity checks and the first review.

| Order | Step | Who | Cost |
| --- | --- | --- | --- |
| 1 | Make the three decisions below | John and David | Free |
| 2 | Open the developer account | The account's owner | $25 once |
| 3 | Build the file Play needs | Code change | Free |
| 4 | Create the app and give Google the signing key | The account's owner | Free |
| 5 | Store page and forms | John and David | Free |
| 6 | Closed test: 12 people for 14 days | Everyone | Free |
| 7 | Apply for production, then release | The account's owner | Free |

Steps 2 and 3 can run at the same time. Start finding testers during step 2, because step 6 takes longest.

## 1. Decisions

**Whose account?** Recommended: a personal account.

| | Personal | Organisation |
| --- | --- | --- |
| Shown publicly on Google Play | Legal name, country, developer email | Legal name, full address, phone, email, D-U-N-S number |
| Needs | ID, and an Android phone to verify with | A registered organisation with a D-U-N-S number (a business ID number) |
| 12-person test | Required | Not in Google's rule, which covers personal accounts only |

A personal account also shows its owner's full address if the app ever earns money. Use a personal Google account, not a work one, and add the other person as a user with admin rights.

**What ages is it for?** Recommended: 13 and over (tick 13–15, 16–17 and 18 and over).

- Nothing in the app sets an age limit: Cloudflare turns speech into text, and its terms have none.
- Ticking any age under 13 brings in Google's Families policy and the US children's privacy law (COPPA). Both treat a child's voice as sensitive, and COPPA generally needs a parent's checked consent. Younger children can still use the website, or the app on a parent's phone.
- The answer has to be true. Google can treat an app as aimed at children if its page uses pictures or words that appeal to them, so write the page for teenagers, adults and parents.
- The UK's rules on children's data apply to all under-18s. Read the ICO's Children's Code before release.

**When?** Recommended: use the closed test as the Android half of the small launch in the [production plan](production-plan.md#5-small-launch), which needs about 20 people for the same two weeks.

- [x] Account: John's, personal
- [ ] Ages: not only 18 and over; choose 13 and over, or all ages
- [x] Start: now

## 2. Developer account

- [ ] Register at [play.google.com/console](https://play.google.com/console), pay the $25 and complete the identity check
- [ ] Verify an Android phone with the Play Console app (personal accounts)
- [ ] Use the support address as the public developer email
- [ ] Turn on two-factor sign-in, and add the second person

## 3. Build the file Play needs

New apps on Play must be uploaded as an Android App Bundle (`.aab`). The workflow makes one beside the APK, on the run's page under Artifacts as `catechesis-play`.

- [x] Add `bundleRelease` to `.github/workflows/android.yml` and keep the `.aab` with the APK
- [x] Update the "app-store" line in [scope.md](scope.md)
- [ ] Back up the signing key and its password in two places that John and David can both reach

The app already targets Android 16 (API 36), which Play requires. It will have to target Android 17 by August 2027.

## 4. Create the app and give Google the signing key

**Do this before any open test or production release. The key can't be changed after that.** By default Google makes a new key. The site would not recognise an app signed with it: the address bar would come back and the widgets would stay empty. People who already have the APK would also have to uninstall it before installing from Play.

- [ ] Create the app: name Catechesis, type App, Free. An app offered as free can't be made paid later
- [ ] In the app signing settings, choose to provide a copy of our own key and follow Play Console's instructions
- [ ] Upload the `.aab` to the internal test, which has no 12-person rule
- [ ] Compare the SHA-256 fingerprint of the "App signing key certificate" in Play Console with the one in `public/.well-known/assetlinks.json`. If they differ, add Google's to the file beside ours and deploy
- [ ] Install from Play over the existing APK. Check that it updates, there is no address bar, and the widgets fill in

## 5. Store page and forms

### Store page

| Item | Needs | Have |
| --- | --- | --- |
| Name | 30 characters | Catechesis |
| Short description | 80 characters | To write |
| Full description | 4,000 characters | To write |
| Icon | 512 × 512 PNG, up to 1 MB | `public/icons/icon-512.png` |
| Banner ("feature graphic") | 1024 × 500 JPEG or PNG, no transparency | To make |
| Phone screenshots | 2 to 8 | To take: Home, a question, a graded answer, the window, and the widgets on a home screen |

- [ ] Write the two descriptions
- [ ] Make the banner and take the screenshots
- [ ] Choose the category (Education) and the countries

### Forms

- [ ] **Privacy policy:** <https://catechesis.co.uk/privacy>. It must name the app or the developer, give a contact, and say how long data is kept and how to delete it. Check it against the finished Data safety form
- [ ] **Access:** nothing is behind a sign-in
- [ ] **Ads:** none
- [ ] **Target audience:** the ages chosen in step 1
- [ ] **Content rating:** a questionnaire. Usernames and figures can be seen by other users, so answer yes to questions about that; names can be reported and hidden
- [ ] **Data safety:** the site counts, because the app opens it and we control it. Suggested answers, to confirm against the form's wording:

| Data | Suggested answer |
| --- | --- |
| Voice | Collected, for the app to work, and optional because answers can be typed. Processed only in memory: we don't save it, and Cloudflare keeps no inputs or outputs from Workers AI. Google then leaves it off the public page |
| Grade reports | Collected only when someone taps Send: the question, their answer and the grades |
| Synced progress | Encrypted on the device with a code we never receive, so it should fall under Google's exemption for data nobody else can read |
| IP address | Used to limit misuse, and in Cloudflare's logs. Check how the form treats it |
| Shared with others | No. Google and Cloudflare process data for us, which Google doesn't count as sharing |
| Encrypted on the way | Yes |
| Username and leaderboard | Only for people who choose them. The username, and for people on the leaderboard the week's points and profile figures, are collected and shown to other users. They are kept until deleted, or for 12 months without a sync |
| Can be deleted | Yes for synced progress, usernames and leaderboard figures, in the app. Reports are emails, so on request |

**Main risk in review:** Google rejects apps that only show a website without its owner's permission. We own the site, `assetlinks.json` proves it, and the widgets add something the site can't do. Show the widgets in the screenshots and mention them in the description.

## 6. Closed test

At least 12 people must be opted in for 14 days in a row when you apply. Someone who leaves and comes back starts again, so aim for 20. Each needs an Android phone and a Google account.

- [ ] Collect about 20 Google account addresses
- [ ] Release to the closed test and send everyone the link to opt in
- [ ] Ask them to practise several times over the two weeks and to add a widget. Google asks how much testers used the app
- [ ] Keep a list of their comments and what was changed because of them, as the application asks for both
- [ ] Include phones from more than one maker, and one where Chrome isn't the default browser

## 7. Production

- [ ] Apply for production access: about the test, the app and why it is ready. Google usually answers within 7 days
- [ ] Release to production, and wait for the review
- [ ] Add the Play link to the site, README and posters
- [ ] Ask people who have the APK to update from Play

## Afterwards

- **Site changes** reach the app without a new release, as now. If one changes what data is collected, update the Data safety form too.
- **Widget or icon changes** need a new `.aab` uploaded to Play. Uploading by hand is enough while these are rare.
- **Once a year**, raise the Android version the app targets, or Play stops accepting updates.

## If we don't use Play

Google is starting to require that apps installed by hand also come from a registered developer. This began in Brazil, Indonesia, Singapore and Thailand on 30 September 2026 and goes worldwide in 2027. Sharing the APK as a file will then get harder unless we register anyway. Publishing on Play registers the app automatically.

## Google's and Cloudflare's pages

- [Testing rule for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Account types](https://support.google.com/googleplay/android-developer/answer/13634885), [what an account needs and shows](https://support.google.com/googleplay/android-developer/answer/13628312) and [registering](https://support.google.com/googleplay/android-developer/answer/6112435)
- [App signing](https://support.google.com/googleplay/android-developer/answer/9842756) and [app bundles](https://developer.android.com/guide/app-bundle)
- [Android version to target](https://support.google.com/googleplay/android-developer/answer/11926878) and [the 2027 requirement](https://developer.android.com/blog/posts/google-play-adaptive-quality-standards)
- [Store page text](https://support.google.com/googleplay/android-developer/answer/9859152) and [pictures](https://support.google.com/googleplay/android-developer/answer/9866151)
- [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) and [privacy policy](https://support.google.com/googleplay/android-developer/answer/10144311)
- [Target audience](https://support.google.com/googleplay/android-developer/answer/9867159) and [Families policy](https://support.google.com/googleplay/android-developer/answer/9893335)
- [Developer verification](https://developer.android.com/developer-verification/guides)
- Cloudflare: [how Workers AI handles data](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
