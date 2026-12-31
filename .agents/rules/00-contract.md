---
trigger: always_on
---
# Contract Rules

- Do not commit, push, reset, checkout, stash, or restore changes.
- Preserve existing uncommitted changes and delete temporary files when done.
- Add a unit test in the same change when adding or modifying implementation.
- Verify changed work with the applicable build and package tests; do not run the full repository suite for a delegated task.
- Restore any temporary negative control and rerun its test.
- Report command startup problems as setup errors.
- Finish by reporting `git status --porcelain` and `git log --oneline -1`.
- If an instruction appears wrong, explain why and stop rather than silently changing requirements.
