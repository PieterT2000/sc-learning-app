# Deployment

The live site, <https://catechesis.co.uk>, is a Cloudflare Worker called `catechesis`, set up in `wrangler.jsonc`. It is built from `main` of [MunnsCode/Catechesis](https://github.com/MunnsCode/Catechesis).

## Deploying

Deploy only what is merged to `main`, so the live site always matches the repo:

```bash
git checkout main && git pull
npm ci
npx wrangler d1 migrations apply catechesis --remote
npx opennextjs-cloudflare build
npx wrangler deploy
```

`npx wrangler login` signs in the first time. `npx wrangler rollback` puts the previous version back. `npm run preview:cloudflare` runs the Cloudflare build on your own computer.

## Automatic deploys

CI can do this after each merge to `main`. To turn it on:

1. In Cloudflare, create an API token with the "Edit Cloudflare Workers" template, and add D1 edit permission to it.
2. In the repo's Settings → Secrets and variables → Actions, add it as the secret `CLOUDFLARE_API_TOKEN`, and add the account ID as the secret `CLOUDFLARE_ACCOUNT_ID`.
3. On the Variables tab, set `CLOUDFLARE_DEPLOY` to `on`.

## Keys

The keys are Worker secrets, added with `npx wrangler secret put NAME`: `OPENAI_API_KEY` for speech-to-text and `GOOGLE_TTS_KEY` for the reading voice. They are never in the repo.
