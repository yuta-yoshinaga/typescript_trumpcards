---
globs: ["src/**/*.ts", "test/**/*.js", "web/*.ts", "web/*.tsx"]
---
# TypeScript and tests

- `src/` contains old page source and is not used by the current page. It is a global script with no imports or exports. Keep its tab indents and CRLF line endings. New files use LF. `dst/` is ignored build output and must not be committed; `npm test` and coverage build first, and `test/load.js` loads `dst/` in a fresh `node:vm`.
- The current page lives in `web/` and uses `engine/` for Blackjack rules. `web/go/` is copied from go_trumpcards at a pinned commit; do not edit it by hand.
- `web/tsconfig.json` checks only `contract.ts`.
- Document `src/` with Japanese TSDoc; missing documentation makes `npm run docs` fail.
- Tests use `node:test` under `test/`; avoid shuffle-dependent assertions and set hands directly. E2e fixes `Math.random` to choose the deck.
- Serve `_site/` over HTTP after `npm run site` or `npm run test:browser`; opening `index.html` directly is unsupported.
- On pushes to `master`, `pages.yml` publishes `npm run site` output from `_site/`; pushes to `develop` do not publish. Add newly used page files and folders to `scripts/build-site.sh`; `test/site.test.js` checks the collection.
- On pushes to `master`, `release-tag.yml` creates the next `v`-prefixed tag and GitHub Release from Conventional Commits. Keep it identical to `reversinodejs`; retain `v1.0.3` as the starting tag on the same commit as `1.0.3`.
