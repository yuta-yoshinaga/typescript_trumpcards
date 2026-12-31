---
globs: ["src/**/*.ts", "test/**/*.js"]
---
# TypeScript and tests

- `src/**/*.ts` are global scripts without imports or exports; load scripts in dependency order from `index.html`.
- Keep `src/` tab indents and CRLF line endings. New files use LF.
- Document `src/` with Japanese TSDoc; an undocumented member fails `npm run docs`.
- `src/` compiles strictly for ES2022 with TypeScript 7. TypeDoc needs TypeScript 6, so it is a separate package in `typedoc/`.
- Tests use `node:test` under `test/`; avoid shuffle-dependent assertions and set hands directly.
- `dst/` is ignored build output; do not commit it. Run `npm run build` after cloning before opening `index.html`. `npm test` and `npm run coverage` build first.
- On pushes to `master`, `pages.yml` publishes `npm run site` output from `_site/`; pushes to `develop` do not publish. Add newly used page files and folders to `scripts/build-site.sh`; `test/site.test.js` checks the collection.
- On pushes to `master`, `release-tag.yml` creates the next `v`-prefixed tag and GitHub Release from Conventional Commits. Keep it identical to `reversinodejs`; retain `v1.0.3` as the starting tag on the same commit as `1.0.3`.
