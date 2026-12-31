---
name: mutation-proof
description: Prove a Node `node --test` test detects a targeted code change by running it once with a literal mutation and again after restoration.
allowed-tools: Read, Grep, Glob, Bash
argument-hint: "<file> <old-literal> <new-literal> -- <test command...>"
---

# Mutation Proof

Use this after adding a test that claims to cover a branch:

```bash
bash .claude/skills/mutation-proof/scripts/mutate.sh src/BlackJack.ts 'if(score < 17){' 'if(score < 16){' -- bash -c 'npm run -s build:test && node --test test/game.test.js'
```

Choose a mutation that breaks the behavior asserted by the test. The literal must match exactly once; zero or multiple matches abort. The script restores the original file before the second run and on interruption.

`PROVEN` means the mutated run reported at least one test and at least one failure, and the restored run passed. Zero tests or zero failures is `INCONCLUSIVE`; syntax or startup errors under mutation prove nothing. `NOT PROVEN` means the mutated test command passed. `BROKEN BASELINE` means the restored test command failed. The script reads test counts from `ℹ tests N` or `# tests N`, and failures from `ℹ fail N` or `# fail N`. More than the default three failures triggers a collateral failure warning. Set `MUTATION_MAX_FAILURES` to change that threshold.

The tests load compiled `.js` files from `build/`, so the command first runs `npm run -s build:test` to compile the changed TypeScript source. Do not use `npm test`: `test/dst.test.js` asserts that `dst/` matches freshly compiled `src/`, so changing any source makes that test fail regardless of whether `test/game.test.js` detects the mutation. That would make every mutation appear `PROVEN`.
