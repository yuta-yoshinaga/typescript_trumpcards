---
globs: ["src/**/*.ts", "test/**/*.js"]
---
# TypeScript and tests

- `src/**/*.ts` are global scripts without imports or exports; load scripts in dependency order from `index.html`.
- Keep `src/` tab indents and CRLF line endings. New files use LF.
- TypeScript is pinned to 5.9 because version 7 removed the ES5 target.
- Tests use `node:test` under `test/`; avoid shuffle-dependent assertions and set hands directly.
- After changing `src/`, run `npm run build` and include the generated `dst/` output.
- `npm run build:test` creates the ignored `build/` files used by `test/load.js`.
