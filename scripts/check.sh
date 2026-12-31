#!/usr/bin/env bash
set -uo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
tmp=$(mktemp -d)
pids=()
stop_tree() {
  local pid=$1 child
  kill -STOP "$pid" 2>/dev/null || return 0
  while read -r child; do [[ -n $child ]] && stop_tree "$child"; done < <(pgrep -P "$pid" 2>/dev/null || true)
  kill -TERM "$pid" 2>/dev/null || true
  kill -CONT "$pid" 2>/dev/null || true
}
cleanup() {
  local pid
  for pid in "${pids[@]}"; do [[ -n $pid ]] && stop_tree "$pid"; done
  for pid in "${pids[@]}"; do [[ -n $pid ]] && wait "$pid" 2>/dev/null || true; done
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
run() { local id=$1; shift; (cd "$root" && "$@") >"$tmp/$id.log" 2>&1; echo $? >"$tmp/$id.rc"; }
run lint npm run lint & pids+=("$!")
run typecheck npm run typecheck & pids+=("$!")
run coverage npm run coverage & pids+=("$!")
run hooks bash scripts/hooks-test.sh & pids+=("$!")
for pid in "${pids[@]}"; do wait "$pid" || true; done
failed=0
for id in lint typecheck coverage hooks; do
  rc=$(cat "$tmp/$id.rc" 2>/dev/null || echo 1)
  if [[ $rc == 0 ]]; then echo "PASS $id"; else echo "FAIL $id (exit $rc)"; tail -n 40 "$tmp/$id.log"; failed=1; fi
done
exit "$failed"
