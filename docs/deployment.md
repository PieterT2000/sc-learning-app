# Deployment

The live site, <https://sc-learning-app.vercel.app/>, is a Vercel project. Environment variables (`OPENAI_API_KEY`, `GOOGLE_TTS_KEY`, and optionally `STT_PROVIDERS`) are set in the Vercel dashboard.

## Current workaround

Vercel deploys from a copy of the repo, `Damunns/sc-learning-app`, not from `MunnsCode/Catechesis`. A merge to `MunnsCode/Catechesis` `main` does not deploy on its own: after each merge, push `main` to the copy.

One-time setup:

```bash
git remote add deploy https://github.com/Damunns/sc-learning-app.git
git config alias.syncdeploy '!git fetch origin && git push deploy origin/main:main'
```

After each merge:

```bash
git syncdeploy
```

## Never push to the copy's `main` any other way

`deploy/main` must only ever be written by `git syncdeploy`, so it is always an exact copy of `origin/main`. A commit pushed straight to it (for a quick fix, a test build or "just to see it live") exists nowhere else, and `origin/main` can no longer fast-forward it: the next `git syncdeploy` is rejected, and the only way back is a force-push to the live site's branch. That happened on 21 December 2026, when four iPhone fixes were pushed straight to the copy and a fifth commit was then added on top of them.

- A fix that is needed live goes through a pull request to `MunnsCode/Catechesis`, then a merge, then `git syncdeploy`. Tell the person who can merge that it is urgent.
- To try a change on a real phone before it is merged, push the branch to the copy under a branch name that is not `main`: Vercel builds a preview from it, and the live site is untouched. Delete the branch afterwards.
- If `git syncdeploy` is rejected, someone pushed to the copy directly. Do not force-push to clear it. Compare `git log origin/main..deploy/main` with `git log deploy/main..origin/main`, make sure nothing on the copy is missing from `main`, and ask whoever owns the Vercel project before a force-push.
- Agents (Claude Code and others) follow the same rule: no push to `deploy` `main` except through `git syncdeploy`, even when asked to "push to prod" without saying how. Open the pull request instead, and say it needs merging and syncing.

## Removing the workaround

Vercel's free plan does not support repos owned by an organisation, so the project can't simply be repointed at `MunnsCode/Catechesis`. The workaround ends when hosting moves to Cloudflare (step 3 of [production-plan.md](production-plan.md)). Then delete `Damunns/sc-learning-app`, the `deploy` remote, and this section.
