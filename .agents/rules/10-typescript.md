---
trigger: always_on
---
# TypeScript Rules

- `engine/` contains the Blackjack, Spanish 21, and Double Exposure rules as ES modules and compiles strictly for ES2022 with TypeScript 7. TypeDoc needs TypeScript 6, so it is a separate package in `typedoc/`.
- `dst/` is ignored build output; do not commit it. Open the page served over HTTP from `_site/` after `npm run site` or `npm run test:browser`; opening `index.html` directly is unsupported. Tests use `node:test`; avoid relying on shuffle order.
- `web/` is the screen. Choose Blackjack, Spanish 21, or Double Exposure with `#/`, `#/spanish21`, or `#/doubleexposure`; differing rules are settings in `engine/variants.ts`. Only `web/go/` is copied from go_trumpcards and must not be fixed by hand; files directly under `web/` (such as `main.tsx`, `gameExec.ts`, `gameApi.ts`, and `vite.config.mjs`) belong to this repository and should be fixed here.
- `master` pushes publish the `npm run site` output through `pages.yml`; `develop` pushes do not. Add new page assets to `scripts/build-site.sh`; `test/site.test.js` checks them.
- `master` pushes run `release-tag.yml`, which creates a `v`-prefixed release tag from Conventional Commits. Keep the workflow identical to `reversinodejs`.
- Run `npm run lint` and `npm run typecheck` for applicable changes.
