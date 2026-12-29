# Deployment

The live site, <https://catechesis.co.uk>, is a Cloudflare Worker called `catechesis`, set up in `wrangler.jsonc`. It is built from `main` of [MunnsCode/Catechesis](https://github.com/MunnsCode/Catechesis).

## Deploying

Merging to `main` deploys. CI (`.github/workflows/ci.yml`) runs the checks, applies any new database migrations, then puts the build live. If a check fails, nothing is deployed and the live site stays as it was. Progress and errors are in the repo's [Actions tab](https://github.com/MunnsCode/Catechesis/actions/workflows/ci.yml).

To run a failed deploy again, open its run there and choose Re-run jobs.

## Undoing a deploy

`npx wrangler rollback` puts the previous version back at once. It needs access to the Cloudflare account; `npx wrangler login` signs in the first time. It does not undo database migrations. Then revert the pull request on GitHub, or the next merge will deploy the same problem again.

## Trying the Cloudflare build

`npm run preview:cloudflare` runs it on your own computer.

## The dev site

A second Worker, `catechesis-dev` (`env.dev` in `wrangler.jsonc`), is for trying a branch before it is merged. It has its own database, and search engines are told to leave it out. Grade reports are not sent from it. Deploy the branch you have checked out with:

```bash
npx wrangler d1 migrations apply catechesis-dev --remote --env dev
npx opennextjs-cloudflare build
npx opennextjs-cloudflare deploy --env dev
```

Move `.env.local` out of the folder first, as the build packs it in. The dev site needs its own keys (`npx wrangler secret put NAME --env dev`); without them, answers are typed and questions are read in the browser's voice. Its voice characters are counted apart from the live site's, though Google's free allowance is shared.

## Setting up (once)

CI signs in to Cloudflare with two secrets, in the repo's Settings → Secrets and variables → Actions:

1. `CLOUDFLARE_API_TOKEN`: in Cloudflare, create an API token with the "Edit Cloudflare Workers" template, add D1 edit permission to it, and limit it to this account and the catechesis.co.uk zone.
2. `CLOUDFLARE_ACCOUNT_ID`: the account ID, shown on the Workers page in Cloudflare.

## Deploying by hand

Only if GitHub Actions is down. Deploy only what is merged to `main`, so the live site always matches the repo:

```bash
git checkout main && git pull
npm ci
npx wrangler d1 migrations apply catechesis --remote
npx opennextjs-cloudflare build
npx wrangler deploy
```

## Keys

The keys are Worker secrets, added with `npx wrangler secret put NAME`: `OPENAI_API_KEY` for speech-to-text and `GOOGLE_TTS_KEY` for the reading voice. They are never in the repo.
