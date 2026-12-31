---
trigger: always_on
---
# TypeScript Rules

- `src/` contains browser global scripts without imports or exports. Add scripts to `index.html` in dependency order.
- Keep TypeScript at 5.9; TypeScript 7 no longer supports the ES5 target used here.
- Run `npm run build` after source changes and include updated `dst/` files.
- Tests use `node:test` and load `build/` through `test/load.js`; avoid relying on shuffle order.
- Run `npm run lint` and `npm run typecheck` for applicable changes.
