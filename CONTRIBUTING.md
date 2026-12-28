# Contributing to the functional reconstruction beta branch

Start with the [no-key quickstart](docs/first-run.md) and the
[support matrix](docs/support-matrix.md). Work on a separate branch based on
`upgrade/functional-reconstruction`; preserve the original main branch.

Use Node 24 and the lockfile. For a proposed change, run:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install chromium
npm run lint
npm run check:setup
npm run test:reconstruction
node scripts/evaluate-reconstruction-model.mjs
npm run build
npm run test:reconstruction:browser
npm run test:reconstruction:api
npm audit --audit-level=high
```

Use owned synthetic fixtures for new behavior by default. If adding a
live test, use a permissioned public demonstration source, describe the
tested interaction and limitations, and avoid importing protected content
or source scripts. No paid inference or production credentials are needed.
A new workflow should preserve evidence-based capability labels and include
an actual browser interaction assertion, not only a successful build.

When reporting a bug, include commit, OS, Node version, exact reproduction
steps, expected and observed behavior, and local verification status.
Redact source tokens and credentials; use [SECURITY.md](SECURITY.md) for
sensitive security findings. Do not claim full source parity from local
checks. The repository's final reuse license is a maintainer decision;
public visibility alone does not establish permission to redistribute it.
