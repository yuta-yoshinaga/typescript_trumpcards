#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
PASS=0
FAIL=0
check() {
  local name=$1 expected=$2; shift 2
  local rc=0
  "$@" >"$TMP/case.out" 2>&1 || rc=$?
  if [ "$rc" -eq "$expected" ]; then echo "ok - $name"; PASS=$((PASS+1)); else echo "FAIL - $name (expected $expected, got $rc)"; cat "$TMP/case.out"; FAIL=$((FAIL+1)); fi
}
verdict() {
  if grep -Fxq "$1" "$TMP/case.out"; then echo "ok - $1"; PASS=$((PASS+1)); else echo "FAIL - expected $1"; cat "$TMP/case.out"; FAIL=$((FAIL+1)); fi
}
repo="$TMP/repo"
mkdir -p "$repo/.claude/skills/land-pr/scripts" "$repo/.claude/skills/mutation-proof/scripts" "$repo/dist" "$repo/test" "$TMP/bin"
git -C "$repo" init -q -b develop
git -C "$repo" config user.name 'Hook Test'
git -C "$repo" config user.email 'hook-test@example.invalid'
printf 'base\n' > "$repo/base.txt"
git -C "$repo" add base.txt
git -C "$repo" commit -qm base
cp "$ROOT/.claude/skills/land-pr/scripts/merge-gate.sh" "$repo/.claude/skills/land-pr/scripts/"
cp "$ROOT/.claude/skills/mutation-proof/scripts/mutate.sh" "$repo/.claude/skills/mutation-proof/scripts/"
chmod +x "$repo/.claude/skills"/*/scripts/*.sh
cat > "$TMP/bin/gh" <<'GH'
#!/usr/bin/env bash
set -euo pipefail
if [[ ${GH_MODE:-} == fail ]]; then exit 7; fi
if [[ ${GH_MODE:-} == flaky ]]; then key="$GH_STATE/$(printf '%s' "$*" | md5sum | cut -c1-32)"; [ -e "$key" ] || { touch "$key"; exit 7; }; fi
if [[ "$1 $2" == 'pr view' ]]; then
  data='{}'; [[ "$*" != *headRefOid* ]] || data="{\"headRefOid\":\"${GH_SHA:-abc123}\"}"
  [[ "$*" != *reviews* ]] || data='{"reviews":[]}'
  [[ "$*" != *comments* ]] || data='{"comments":[]}'
  jq -r "${*: -1}" <<< "$data"
elif [[ "$1 $2" == 'pr checks' ]]; then
  jobs='[{"bucket":"pass","name":"Hook Tests"},{"bucket":"pass","name":"Lint"},{"bucket":"pass","name":"Tests"}]'
  case ${GH_MODE:-green} in
    pending) data=$(jq -c '.[0].bucket="pending"' <<< "$jobs") ;;
    failing) data=$(jq -c '.[0].bucket="fail"' <<< "$jobs") ;;
    cancel) data=$(jq -c '.[0].bucket="cancel"' <<< "$jobs") ;;
    missing) data=$(jq -c '.[1:]' <<< "$jobs") ;;
    no-page) data=$(jq -c '.[0:-1]' <<< "$jobs") ;;
    others) data='[{"bucket":"pass","name":"Other workflow"}]' ;;
    aging) data=$(jq -c '.+[{"bucket":"pending","name":"renovate/stability-days"}]' <<< "$jobs") ;;
    aging-four) data=$(jq -c '.[1:]+[{"bucket":"pending","name":"renovate/stability-days"}]' <<< "$jobs") ;;
    *) data=$jobs ;;
  esac
  printf '%s\n' "$data"
elif [[ "$1" == api ]]; then echo '[]'; fi
GH
chmod +x "$TMP/bin/gh"
export PATH="$TMP/bin:$PATH" GH_STATE="$TMP/gh-state" GATE_RETRY_WAIT=0
mkdir -p "$GH_STATE"
merge="$repo/.claude/skills/land-pr/scripts/merge-gate.sh"
check 'merge gate all pass' 0 env GH_MODE=green GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate exactly three required jobs' 0 env GH_MODE=green GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate pending blocks' 1 env GH_MODE=pending GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate failing blocks' 1 env GH_MODE=failing GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate cancelled blocks' 1 env GH_MODE=cancel GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate SHA mismatch blocks' 1 env GH_MODE=green GH_SHA=wrong bash "$merge" 12 abc123
check 'merge gate missing required job blocks' 1 env GH_MODE=missing GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate other workflow only blocks' 1 env GH_MODE=others GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate gh failure blocks' 1 env GH_MODE=fail GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate ignores the pending age of an update' 0 env GH_MODE=aging GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate does not count the age of an update' 1 env GH_MODE=aging-four GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate transient connection recovers' 0 env GH_MODE=flaky GH_SHA=abc123 bash "$merge" 12 abc123
mutate="$repo/.claude/skills/mutation-proof/scripts/mutate.sh"
printf 'const state = "ORIGINAL"\n' > "$TMP/sample.js"
check 'mutation PROVEN' 0 bash "$mutate" "$TMP/sample.js" ORIGINAL MUTATED -- bash -c 'if grep -q MUTATED "$1"; then printf "ℹ tests 1\\nℹ fail 1\\n"; exit 1; else printf "ℹ tests 1\\nℹ fail 0\\n"; exit 0; fi' _ "$TMP/sample.js"
grep -q ORIGINAL "$TMP/sample.js" && ! grep -q MUTATED "$TMP/sample.js" && { echo 'ok - PROVEN restores file'; PASS=$((PASS+1)); } || { echo 'FAIL - PROVEN restore'; FAIL=$((FAIL+1)); }
check 'mutation NOT PROVEN' 1 bash "$mutate" "$TMP/sample.js" ORIGINAL MUTATED -- true
grep -q ORIGINAL "$TMP/sample.js" && ! grep -q MUTATED "$TMP/sample.js" && { echo 'ok - NOT PROVEN restores file'; PASS=$((PASS+1)); } || { echo 'FAIL - NOT PROVEN restore'; FAIL=$((FAIL+1)); }
printf 'ORIGINAL ORIGINAL\n' > "$TMP/twice.js"
check 'mutation duplicate literal aborts' 3 bash "$mutate" "$TMP/twice.js" ORIGINAL MUTATED -- true
[ "$(cat "$TMP/twice.js")" = 'ORIGINAL ORIGINAL' ] && { echo 'ok - duplicate leaves file unchanged'; PASS=$((PASS+1)); } || { echo 'FAIL - duplicate changed file'; FAIL=$((FAIL+1)); }
printf 'OLD\r\nKEEP\r\n' > "$TMP/crlf.js"
check 'mutation keeps CRLF bytes' 0 bash "$mutate" "$TMP/crlf.js" OLD NEW -- bash -c 'if grep -q NEW "$1"; then printf "# tests 1\\n# fail 1\\n"; exit 1; else printf "# tests 1\\n# fail 0\\n"; exit 0; fi' _ "$TMP/crlf.js"
python3 -I - "$TMP/crlf.js" <<'PY'
from pathlib import Path
import sys
assert Path(sys.argv[1]).read_bytes() == b'OLD\r\nKEEP\r\n'
PY
echo 'ok - CRLF restored exactly'; PASS=$((PASS+1))
check 'mutation zero tests is inconclusive' 1 bash "$mutate" "$TMP/sample.js" ORIGINAL MUTATED -- bash -c 'if grep -q MUTATED "$1"; then printf "ℹ tests 0\\nℹ fail 0\\n"; exit 1; else printf "ℹ tests 1\\nℹ fail 0\\n"; exit 0; fi' _ "$TMP/sample.js"
verdict INCONCLUSIVE
check 'mutation zero failures is inconclusive' 1 bash "$mutate" "$TMP/sample.js" ORIGINAL MUTATED -- bash -c 'if grep -q MUTATED "$1"; then printf "# tests 1\\n# fail 0\\n"; exit 1; else printf "# tests 1\\n# fail 0\\n"; exit 0; fi' _ "$TMP/sample.js"
verdict INCONCLUSIVE
mkdir -p "$TMP/restore-parent"; printf 'OLD\n' > "$TMP/restore-parent/item.js"
check 'mutation restore failure exits 4' 4 bash "$mutate" "$TMP/restore-parent/item.js" OLD NEW -- bash -c 'rm -rf "$1"; printf blocked > "$1"' _ "$TMP/restore-parent"
backup_path=$(sed -n 's/.*backup kept at //p' "$TMP/case.out" | head -n 1)
[[ -f $backup_path ]] && { echo 'ok - restore failure retains backup'; PASS=$((PASS+1)); } || { echo 'FAIL - restore backup missing'; FAIL=$((FAIL+1)); }
rm -f "$backup_path"; rm -rf "$TMP/restore-parent"
printf 'const x = 1\n' > "$TMP/failures.js"
check 'four failures warns above limit' 0 bash "$mutate" "$TMP/failures.js" 'const x = 1' 'const x = 2' -- bash -c 'if grep -q "const x = 2" "$1"; then printf "ℹ tests 4\\nℹ fail 4\\n"; exit 1; else printf "ℹ tests 1\\nℹ fail 0\\n"; exit 0; fi' _ "$TMP/failures.js"
grep -Fq 'WARNING: mutation caused 4 failures/errors' "$TMP/case.out" && { echo 'ok - four failures warning'; PASS=$((PASS+1)); } || { echo 'FAIL - four failures warning missing'; FAIL=$((FAIL+1)); }
verdict PROVEN
check 'three failures does not warn' 0 bash "$mutate" "$TMP/failures.js" 'const x = 1' 'const x = 2' -- bash -c 'if grep -q "const x = 2" "$1"; then printf "# tests 3\\n# fail 3\\n"; exit 1; else printf "# tests 1\\n# fail 0\\n"; exit 0; fi' _ "$TMP/failures.js"
verdict PROVEN
! grep -Fq 'WARNING:' "$TMP/case.out" && { echo 'ok - three failures no warning'; PASS=$((PASS+1)); } || { echo 'FAIL - three failures warned'; FAIL=$((FAIL+1)); }

# Interrupting check.sh must stop every command below it, including active grandchildren.
mkdir -p "$TMP/check/scripts"
cp "$ROOT/scripts/check.sh" "$TMP/check/scripts/"
cat > "$TMP/bin/npm" <<'NPM'
#!/usr/bin/env bash
sleep 100 &
printf '%s %s\n' "$$" "$!" >> "$PROCESS_IDS"
wait
NPM
chmod +x "$TMP/bin/npm"
cat > "$TMP/check/scripts/hooks-test.sh" <<'HOOKS'
#!/usr/bin/env bash
sleep 100 &
printf '%s %s\n' "$$" "$!" >> "$PROCESS_IDS"
wait
HOOKS
chmod +x "$TMP/check/scripts/hooks-test.sh"
printf '#!/bin/sh\n"%s" "$@"\nsleep 0.3\n' "$(command -v pgrep)" > "$TMP/bin/pgrep"
chmod +x "$TMP/bin/pgrep"
PROCESS_IDS="$TMP/process-ids" PATH="$TMP/bin:$PATH" bash "$TMP/check/scripts/check.sh" >"$TMP/check.log" 2>&1 &
check_pid=$!
for _ in {1..100}; do
  if [[ -f $TMP/process-ids ]] && [[ $(cut -d' ' -f1 "$TMP/process-ids" | sort -u | wc -l) -ge 2 ]]; then break; fi
  sleep 0.05
done
kill -TERM "$check_pid" 2>/dev/null || true
set +e; wait "$check_pid"; check_rc=$?; set -e
if [[ $check_rc == 143 ]]; then
  alive=0
  for pid in $(tr ' ' '\n' <"$TMP/process-ids" | sort -u); do
    state=$(ps -o stat= -p "$pid" 2>/dev/null || true)
    [[ -n $state && $state != Z* ]] && { echo "child $pid state=$state"; kill -KILL "$pid" 2>/dev/null || true; alive=1; }
  done
  if [[ $alive == 0 ]]; then echo 'ok - check.sh stops child processes on TERM'; PASS=$((PASS+1)); else echo 'FAIL - check.sh left child processes'; cat "$TMP/check.log"; FAIL=$((FAIL+1)); fi
else echo "FAIL - check.sh TERM exit was $check_rc"; cat "$TMP/check.log"; FAIL=$((FAIL+1)); fi
echo "$PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
