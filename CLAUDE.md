# TypeScript Trump Cards

## Overview

This repository is a browser Blackjack game. `index.html` loads compiled scripts from `dst/` and supporting JavaScript from `js/`; open `index.html` in a browser to play. `dst/` is ignored build output and must not be committed. After cloning, run `npm run build` before opening `index.html`. `npm test` and `npm run coverage` build first.

## Requirements and commands

- Node.js version is set in `.node-version`; use npm. Repository hooks use `jq` and `python3`.
- `npm ci` installs the locked dependencies. jQuery, Bootstrap, and Bootswatch are npm dependencies; `npm run build` copies them into `dst/lib/`. Do not commit these copies. Renovate opens updates, and Browser Tests check the page. Add a theme by adding its radio input to `index.html`.

```sh
npm run build
npm test
npm run coverage
npm run lint
npm run typecheck
npm run docs
npm run site
npm run test:browser             # needs npx playwright install --only-shell chromium
scripts/hooks-test.sh
scripts/check.sh
scripts/shared-hooks.sh check         # needs network access
scripts/shared-hooks.sh sync <40-digit SHA>
```

## Architecture and generated files

- Run `npm ci --prefix typedoc` before `npm run docs` or `npm run site`.
- `src/` contains global scripts without exports. Adding imports or exports makes TypeScript emit references to `exports`, which breaks these scripts in the page. Add new scripts to `index.html` with their dependencies first.
- `engine/` contains an unpublished ES module rules engine with the same commands and responses as `go_trumpcards`; it is not yet used by the page. `test/fixtures/go-blackjack.json` records Go responses and can be regenerated with `record-go-blackjack.go`.
- Document `src/` in Japanese TSDoc. `npm run site` generates TypeDoc output in `_site/docs/`, published at https://yuta-yoshinaga.github.io/typescript_trumpcards/docs/. Missing class, method, property, or variable documentation fails the build. The `typedoc/package.json` override avoids the vulnerable minimatch version used by TypeDoc.
- On a push to `master`, `pages.yml` publishes the output of `npm run site` from `_site/` to https://yuta-yoshinaga.github.io/typescript_trumpcards/. Pushes to `develop` do not publish. If the page starts using a new file or folder, add it to `scripts/build-site.sh`; `test/site.test.js` checks the collected site.
- On a push to `master`, `release-tag.yml` chooses the next version from Conventional Commits and creates a `v`-prefixed tag and GitHub Release (`feat` increments minor; `fix` and similar changes increment patch). Keep this file identical to `reversinodejs`. Tags without `v` are ignored, so keep `v1.0.3` as the starting point (on the same commit as `1.0.3`).
- `src/` compiles strictly for ES2022 with TypeScript 7. TypeDoc needs TypeScript 6, so it is a separate package in `typedoc/`.
- Files in the shared-hooks manifest are distributed from `repo-standards`. Fix them there, then sync them here.

## Tests and style

- Tests are `test/*.test.js` using `node:test`. `test/load.js` reads `dst/` in a fresh `node:vm` context. Tests do not depend on shuffle order; hands are set by directly replacing private fields. Expected values record current behavior.
- `npm run test:browser` opens `_site/` in a real browser and fails if a library update breaks the page.
- A natural (21 with the first two cards) beats a drawn 21 for either side, and two naturals tie, as in `go_trumpcards`.
- `src/`, `js/`, `index.html`, and `README.md` use CRLF; `src/` uses tabs. New files use LF.

## Hooks and workflow

- `.claude/hooks/npm-gate.sh` runs lint, typecheck, and tests before a commit containing `.ts`, `.js`, `.mjs`, or `.cjs` files, `package.json`, `package-lock.json`, `tsconfig.json`, or `biome.json`. It needs `npm ci` to have run. `dele-receipt` does not check TypeScript changes and still reports `ok`; run `scripts/check.sh` after a delegated change.
- Use the `land-pr` skill to prepare or land a pull request and the `mutation-proof` skill to show a test catches a regression. Use the `vacuous-test-hunter` agent to review test assertions.
- `develop` is the default branch and pull request target. Pushes, pull request creation, and merges require the user's explicit instruction in the current session.
- `renovate.json` has Renovate open update pull requests against `develop` on Monday mornings (Asia/Tokyo). It merges minor and patch updates into `develop` by itself once every check passes. A person merges major updates, the grouped actions below, and every release to `master`. It keeps TypeScript below 7 in `typedoc/` until TypeDoc supports TypeScript 7. Renovate groups `release-tag.yml` actions and the Pages deploy actions for a person to review because they do not run on pull requests.
- GitHub rulesets protect `develop` and `master`: change them through a pull request that passes `Hook Tests`, `Lint`, `Tests`, and `Browser Tests`. Keep these names the same in `ci.yml`, the ruleset, and `merge-gate.sh`.
- Use Conventional Commits: `<type>[optional scope]: <description>`.
