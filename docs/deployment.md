# Deployment

The live site, <https://sc-learning-app.vercel.app/>, is a Vercel project. Environment variables (`OPENAI_API_KEY`, `GROQ_API_KEY`, `AZURE_SPEECH_*`, `RESEND_API_KEY` for grade reports, and optionally `STT_PROVIDERS` and `STT_TRIGGER_PROVIDERS`) are set in the Vercel dashboard.

## Current workaround

Vercel deploys from a private copy of the repo, `Damunns/sc-learning-app`, not from `PieterT2000/sc-learning-app`. A merge to `PieterT2000/main` does not deploy on its own: after each merge, push `main` to the copy.

One-time setup:

```bash
git remote add deploy https://github.com/Damunns/sc-learning-app.git
git config alias.syncdeploy '!git fetch origin && git push deploy origin/main:main'
```

After each merge:

```bash
git syncdeploy
```

## Removing the workaround

Someone with admin rights on `PieterT2000/sc-learning-app` repoints the Vercel project's Git connection to that repo (Vercel → Project → Settings → Git). Then delete `Damunns/sc-learning-app`, the `deploy` remote, and this section.
