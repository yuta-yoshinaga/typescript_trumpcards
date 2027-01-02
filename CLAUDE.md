# TypeScript Trump Cards

## Overview

This repository publishes a React page from `web/` with Blackjack, Spanish 21, Double Exposure, and Casino War. Choose a game with `#/`, `#/spanish21`, `#/doubleexposure`, or `#/casinowar`; differing Blackjack rules are settings in `engine/variants.ts`. Open the page served over HTTP from `_site/` after `npm run site` or `npm run test:browser`; opening `index.html` directly is unsupported.

## Requirements and commands

- Node.js version is set in `.node-version`; use npm. Repository hooks use `jq` and `python3`.
- `web/` contains the Vite entry page and local engine adapters. `web/go/` is copied from go_trumpcards at a pinned commit; do not edit it by hand. `node scripts/go-screen.mjs check` compares the copy without network access and runs in the Lint job; fix the screen in go_trumpcards and use `node scripts/go-screen.mjs sync <SHA>` to update it. To copy one more file, first add its path to `web/go-screen.json` with an empty hash.

```sh
npm run build
npm test                       # runs npm run build first
npm run coverage               # runs npm run build first
npm run lint
npm run typecheck
npm run docs
npm run site
npm run test:browser             # needs npx playwright install --only-shell chromium
scripts/hooks-test.sh
scripts/check.sh
scripts/shared-hooks.sh check         # needs network access
scripts/shared-hooks.sh sync <40-digit SHA>
node scripts/go-screen.mjs check
node scripts/go-screen.mjs sync <SHA>
```

## Architecture and generated files

- Run `npm ci --prefix typedoc` before `npm run docs` or `npm run site`.
- `web/` is the current React page, and `engine/` provides the game rules as ES modules, with the same commands and responses as `go_trumpcards`. `web/useGameHint.ts` replaces Go's hook, whose original imports the hints of every game. A new game needs a row in `web/games.tsx`, `web/gameExec.ts`, `web/gameApi.ts`, and `web/useGameHint.ts`, its files in `web/go-screen.json`, an export from `engine/index.ts`, a check in `web/contract.ts`, and its engine file in `typedoc/typedoc.json`. `test/fixtures/go-blackjack.json`, `go-spanish21.json`, and `go-doubleexposure.json` record Go responses. `record-go-blackjack.go` takes the game's name as its first argument.
- `go-casinowar.json` comes from `record-go-game.go`, which takes one definition per game; record the next games with it. `test/replay.js` replays a recording.
- A reset with settings keeps the variant here; Go loses it ([go_trumpcards#12277](https://github.com/yuta-yoshinaga/go_trumpcards/issues/12277)). The recorder puts it back.
- Document `engine/` in Japanese TSDoc. `npm run site` generates TypeDoc output in `_site/docs/`, published at https://yuta-yoshinaga.github.io/typescript_trumpcards/docs/. Missing class, method, property, or variable documentation fails the build. The `typedoc/package.json` override avoids the vulnerable minimatch version used by TypeDoc.
- On a push to `master`, `pages.yml` publishes the output of `npm run site` from `_site/` to https://yuta-yoshinaga.github.io/typescript_trumpcards/. Pushes to `develop` do not publish. If the page starts using a new file or folder, add it to `scripts/build-site.sh`; `test/site.test.js` checks the collected site.
- On a push to `master`, `release-tag.yml` chooses the next version from Conventional Commits and creates a `v`-prefixed tag and GitHub Release (`feat` increments minor; `fix` and similar changes increment patch). Keep this file identical to `reversinodejs`. Tags without `v` are ignored, so keep `v1.0.3` as the starting point (on the same commit as `1.0.3`).
- `engine/` compiles strictly for ES2022 with TypeScript 7. TypeDoc needs TypeScript 6, so it is a separate package in `typedoc/`.
- Files in the shared-hooks manifest are distributed from `repo-standards`. Fix them there, then sync them here.

## Tests and style

- Tests are `test/*.test.js` using `node:test`; the browser test serves `_site/` over HTTP.
- In standard Blackjack, a natural (21 with the first two cards) beats a drawn 21 for either side, and two naturals tie, as in `go_trumpcards`.
- `dst/` is ignored build output and must not be committed. Tests do not depend on shuffle order; e2e fixes `Math.random` to choose the deck.
- `web/tsconfig.json` checks only `contract.ts`.
- `README.md` uses CRLF. New files use LF. Indent `engine/` with tabs.

## Hooks and workflow

- `.claude/hooks/npm-gate.sh` runs lint, typecheck, and tests before a commit containing `.ts`, `.tsx`, `.js`, `.mjs`, or `.cjs` files, `package.json`, `package-lock.json`, `tsconfig.json`, or `biome.json`. It needs `npm ci` to have run. `dele-receipt` does not check TypeScript changes and still reports `ok`; run `scripts/check.sh` after a delegated change.
- Use the `land-pr` skill to prepare or land a pull request and the `mutation-proof` skill to show a test catches a regression. Use the `vacuous-test-hunter` agent to review test assertions.
- `develop` is the default branch and pull request target. Pushes, pull request creation, and merges require the user's explicit instruction in the current session.
- `renovate.json` has Renovate open update pull requests against `develop` on Monday mornings (Asia/Tokyo). It merges minor and patch updates into `develop` by itself once every check passes. A person merges major updates, the grouped actions below, and every release to `master`. It keeps TypeScript below 7 in `typedoc/` until TypeDoc supports TypeScript 7. Renovate groups `release-tag.yml` actions and the Pages deploy actions for a person to review because they do not run on pull requests. Screen libraries follow the go_trumpcards frontend versions, so a person must check and merge their updates.
- GitHub rulesets protect `develop` and `master`: change them through a pull request that passes `Hook Tests`, `Lint`, `Tests`, and `Browser Tests`. Keep these names the same in `ci.yml`, the ruleset, and `merge-gate.sh`.
- Use Conventional Commits: `<type>[optional scope]: <description>`.
