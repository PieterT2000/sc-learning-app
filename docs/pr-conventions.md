# Pull request conventions

## Branch names

`type/short-name`, for example `feat/say-im-done` or `docs/scope-cleanup`.

## Types

| Type | Use for |
| --- | --- |
| `feat` | A new feature or a change to how the app behaves |
| `fix` | A bug fix |
| `docs` | Documentation and design files only |
| `refactor` | Code changes that don't change behaviour |
| `chore` | Tooling, CI, dependencies and config |

## Titles and commits

PR titles and commit messages use `type(scope): description`, for example `fix(hands-free): remove voice skip`. The scope is optional. The description is lower case, in the present tense, with no full stop.

PRs are squash-merged, so the PR title becomes the commit message on `main`.

## Description

- **Summary:** what changed and why, as a short paragraph or a list. Small PRs can skip the heading.
- **Checks** (or **Verified**): the checks that pass (`npx tsc --noEmit`, `npm run test:scoring`, `npm run test:progress`, `npm run test:camera`, `npm run test:stt`, `npm run test:jumpin`, `npm run test:guard`, `npm run test:report`, `npm run test:sync`, `npm run test:usernames`, `npm run test:voice`, `npm run test:tips`, `npm run build`), anything tried by hand, and anything not yet tried, such as on a phone.

## Renaming a branch

Renaming a PR's branch on GitHub closes the PR. Choose the branch name before opening the PR.
