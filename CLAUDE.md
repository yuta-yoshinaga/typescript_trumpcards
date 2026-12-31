# TypeScript Trump Cards

## Overview

This repository is a browser Blackjack game. `index.html` loads compiled scripts from `dst/` and supporting JavaScript from `js/`; open `index.html` in a browser to play. `dst/` is ignored build output and must not be committed. After cloning, run `npm run build` before opening `index.html`. `npm test` and `npm run coverage` build first.

## Requirements and commands

- Node.js version is set in `.node-version`; use npm. Repository hooks use `jq` and `python3`.
- `npm ci` installs the locked dependencies.

```sh
npm run build
npm test
npm run coverage
npm run lint
npm run typecheck
npm run docs
npm run site
scripts/hooks-test.sh
scripts/check.sh
scripts/shared-hooks.sh check         # needs network access
scripts/shared-hooks.sh sync <40-digit SHA>
```

## Architecture and generated files

- `src/` contains global scripts without exports. Adding imports or exports makes TypeScript emit references to `exports`, which breaks these scripts in the page. Add new scripts to `index.html` with their dependencies first.
- Document `src/` in Japanese TSDoc. `npm run site` generates TypeDoc output in `_site/docs/`, published at https://yuta-yoshinaga.github.io/typescript_trumpcards/docs/. Missing class, method, property, or variable documentation fails the build. The `package.json` override avoids the vulnerable minimatch version used by TypeDoc.
- On a push to `master`, `pages.yml` publishes the output of `npm run site` from `_site/` to https://yuta-yoshinaga.github.io/typescript_trumpcards/. Pushes to `develop` do not publish. If the page starts using a new file or folder, add it to `scripts/build-site.sh`; `test/site.test.js` checks the collected site.
- On a push to `master`, `release-tag.yml` chooses the next version from Conventional Commits and creates a `v`-prefixed tag and GitHub Release (`feat` increments minor; `fix` and similar changes increment patch). Keep this file identical to `reversinodejs`. Tags without `v` are ignored, so keep `v1.0.3` as the starting point (on the same commit as `1.0.3`).
- TypeScript is pinned to 5.9. TypeScript 7 removed the ES5 target and does not compile this project.
- Files in the shared-hooks manifest are distributed from `go_trumpcards`. Fix them there, then sync them here.

## Tests and style

- Tests are `test/*.test.js` using `node:test`. `test/load.js` reads `dst/` in a fresh `node:vm` context. Tests do not depend on shuffle order; hands are set by directly replacing private fields. Expected values record current behavior.
- A natural (21 with the first two cards) beats a drawn 21 for either side, and two naturals tie, as in `go_trumpcards`.
- `src/`, `js/`, `index.html`, and `README.md` use CRLF; `src/` uses tabs. New files use LF.

## Hooks and workflow

- `.claude/hooks/npm-gate.sh` runs lint, typecheck, and tests before a commit containing `.ts`, `.js`, `.mjs`, or `.cjs` files, `package.json`, `package-lock.json`, `tsconfig.json`, or `biome.json`. It needs `npm ci` to have run. `dele-receipt` does not check TypeScript changes and still reports `ok`; run `scripts/check.sh` after a delegated change.
- Use the `land-pr` skill to prepare or land a pull request and the `mutation-proof` skill to show a test catches a regression. Use the `vacuous-test-hunter` agent to review test assertions.
- `develop` is the default branch and pull request target. Pushes, pull request creation, and merges require the user's explicit instruction in the current session.
- `renovate.json` has Renovate open update pull requests against `develop` on Monday mornings (Asia/Tokyo). It never merges them, and it keeps TypeScript below 6. Renovate groups `release-tag.yml` actions and the Pages deploy actions for a person to review because they do not run on pull requests.
- GitHub rulesets protect `develop` and `master`: change them through a pull request that passes `Hook Tests`, `Lint`, and `Tests`. Keep these names the same in `ci.yml`, the ruleset, and `merge-gate.sh`.
- Use Conventional Commits: `<type>[optional scope]: <description>`.
