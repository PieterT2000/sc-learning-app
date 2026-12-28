# CLAUDE.md

- [README.md](README.md): what the app is, setup, how it works, project layout
- [docs/scope.md](docs/scope.md): aim and scope; check new work against it
- [docs/roadmap.md](docs/roadmap.md): open work
- [docs/ideas.md](docs/ideas.md): possible features not yet planned
- [docs/pr-conventions.md](docs/pr-conventions.md): branch names, PR titles, commit messages and descriptions
- [docs/deployment.md](docs/deployment.md): merging to `main` does not deploy on its own; run `git syncdeploy` after each merge, and never push to the `deploy` remote's `main` any other way

Before a pull request, run `npx tsc --noEmit`, `npm run test:scoring`, `npm run test:progress`, `npm run test:camera`, `npm run test:stt`, `npm run test:jumpin`, `npm run test:guard`, `npm run test:report`, `npm run test:fisher` and `npm run build` (the same checks as CI).
