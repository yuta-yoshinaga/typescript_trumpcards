---
trigger: always_on
---
# TypeScript Rules

- `src/` contains browser global scripts without imports or exports. Add scripts to `index.html` in dependency order.
- `src/` compiles strictly for ES2022 with TypeScript 7. TypeDoc needs TypeScript 6, so it is a separate package in `typedoc/`.
- `dst/` is ignored build output; do not commit it. After cloning, run `npm run build` before opening `index.html`. `npm test` and `npm run coverage` build first.
- Tests use `node:test` and load `dst/` through `test/load.js`; avoid relying on shuffle order.
- `master` pushes publish the `npm run site` output through `pages.yml`; `develop` pushes do not. Add new page assets to `scripts/build-site.sh`; `test/site.test.js` checks them.
- `master` pushes run `release-tag.yml`, which creates a `v`-prefixed release tag from Conventional Commits. Keep the workflow identical to `reversinodejs`.
- Run `npm run lint` and `npm run typecheck` for applicable changes.
