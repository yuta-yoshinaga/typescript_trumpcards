---
globs: ["engine/**/*.ts", "test/**/*.js", "web/*.ts", "web/*.tsx"]
---
# TypeScript and tests

- `engine/` contains Blackjack, Spanish 21, Double Exposure, and Casino War rules as ES modules; Casino War is in `engine/casino-war.ts`. New files use LF. `dst/` is ignored build output and must not be committed; tests compile engine modules first.
- The page lives in `web/`; choose a game with `#/`, `#/spanish21`, `#/doubleexposure`, or `#/casinowar`. Differing Blackjack rules are settings in `engine/variants.ts`. `web/go/` is copied from go_trumpcards at a pinned commit; do not edit it by hand.
- `web/tsconfig.json` checks only `contract.ts`.
- Document `engine/` with Japanese TSDoc; missing documentation makes `npm run docs` fail.
- Tests use `node:test` under `test/`; avoid shuffle-dependent assertions and set hands directly. E2e fixes `Math.random` to choose the deck.
- Serve `_site/` over HTTP after `npm run site` or `npm run test:browser`; opening `index.html` directly is unsupported.
- On pushes to `master`, `pages.yml` publishes `npm run site` output from `_site/`; pushes to `develop` do not publish. Add newly used page files and folders to `scripts/build-site.sh`; `test/site.test.js` checks the collection.
- On pushes to `master`, `release-tag.yml` creates the next `v`-prefixed tag and GitHub Release from Conventional Commits. Keep it identical to `reversinodejs`; retain `v1.0.3` as the starting tag on the same commit as `1.0.3`.
