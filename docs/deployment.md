# Deployment

The live site, <https://catechesis.co.uk>, is a Cloudflare Worker called `catechesis`, set up in `wrangler.jsonc`. It is built from `main` of [MunnsCode/Catechesis](https://github.com/MunnsCode/Catechesis).

## Deploying

Merging to `main` deploys. CI (`.github/workflows/ci.yml`) runs the checks, applies any new database migrations, then puts the build live. If a check fails, nothing is deployed and the live site stays as it was. Progress and errors are in the repo's [Actions tab](https://github.com/MunnsCode/Catechesis/actions/workflows/ci.yml).

To run a failed deploy again, open its run there and choose Re-run jobs.

## Undoing a deploy

`npx wrangler rollback` puts the previous version back at once. It needs access to the Cloudflare account; `npx wrangler login` signs in the first time. It does not undo database migrations. Then revert the pull request on GitHub, or the next merge will deploy the same problem again.

## Trying the Cloudflare build

`npm run preview:cloudflare` runs it on your own computer.

## Setting up (once)

CI signs in to Cloudflare with two secrets, in the repo's Settings → Secrets and variables → Actions:

1. `CLOUDFLARE_API_TOKEN`: in Cloudflare, create an API token with the "Edit Cloudflare Workers" template, add D1 edit permission to it, and limit it to this account and the catechesis.co.uk zone.
2. `CLOUDFLARE_ACCOUNT_ID`: the account ID, shown on the Workers page in Cloudflare.

## Reviewing names

`/admin` lists the usernames on the leaderboard, with Remove, Ban and Unban. Cloudflare Access decides who can open it, and until it is set up the page refuses everyone. Set it up before the leaderboard goes live:

1. In Cloudflare, open Zero Trust and choose a team name if asked. The team's address is `https://<team name>.cloudflareaccess.com`.
2. Under Access → Applications, add a self-hosted application with two addresses: `catechesis.co.uk/admin` and `catechesis.co.uk/api/admin`.
3. Give it one Allow policy that includes only John's and David's email addresses.
4. Copy the application's Audience (AUD) tag.
5. In `wrangler.jsonc`, set `ACCESS_TEAM` (the team's address, with no slash at the end) and `ACCESS_AUD` (the tag). Neither is secret. If the application is made again, its tag changes.
6. Open <https://catechesis.co.uk/admin>. It should ask you to sign in, then list the names. In a private window, check that an address not on the list is refused.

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

`GOOGLE_TTS_KEY`, for the reading voice, is a Worker secret, added with `npx wrangler secret put GOOGLE_TTS_KEY`. It is never in the repo. Speech-to-text needs no key: it uses the `AI` binding in `wrangler.jsonc`.
