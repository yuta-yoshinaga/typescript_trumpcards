#!/usr/bin/env bash
set -uo pipefail
usage() { echo 'Usage: mutate.sh <file> <old-literal> <new-literal> -- <test command...>' >&2; exit 2; }
[[ $# -ge 5 ]] || usage
file=$1 old=$2 new=$3; shift 3
[[ ${1:-} == -- ]] || usage
shift
[[ $# -gt 0 && -f $file ]] || usage
backup=$(mktemp) || exit 2
cp -- "$file" "$backup" || { rm -f "$backup"; exit 2; }
restore() {
  if ! cp -- "$backup" "$file"; then
    printf 'mutate.sh: could not restore %s; backup kept at %s\n' "$file" "$backup" >&2
    return 4
  fi
  rm -f -- "$backup" "${backup}".*
}
trap 'restore || exit 4' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
python3 -I - "$file" "$old" "$new" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]); data=p.read_bytes(); old=sys.argv[2].encode(); new=sys.argv[3].encode(); n=data.count(old)
if n != 1:
 print(f'mutate.sh: expected old literal exactly once, found {n}; aborting', file=sys.stderr); sys.exit(3)
p.write_bytes(data.replace(old,new,1))
PY
rc=$?; (( rc == 0 )) || exit "$rc"
set +e
"$@" >"${backup}.mutated-output" 2>&1; mutated_rc=$?
cat "${backup}.mutated-output"
summary=$(python3 -I - "${backup}.mutated-output" <<'PY'
import re,sys
text=open(sys.argv[1],encoding='utf-8',errors='replace').read()
def last(pattern):
    found=re.findall(pattern,text,re.M)
    return int(found[-1]) if found else 0
tests=last(r'^\s*(?:ℹ tests|# tests) (\d+)\s*$')
fail=last(r'^\s*(?:ℹ fail|# fail) (\d+)\s*$')
print(tests, fail)
PY
)
read -r mutated_runs mutated_bad <<<"$summary"
threshold=${MUTATION_MAX_FAILURES:-3}
if (( mutated_bad > threshold )); then echo "WARNING: mutation caused $mutated_bad failures/errors (limit $threshold); it may have broken more than the target." >&2; fi
restore || exit 4; trap - EXIT INT TERM
"$@" >"${backup}.restored-output" 2>&1; restored_rc=$?; cat "${backup}.restored-output"
rm -f "${backup}.mutated-output" "${backup}.restored-output"
if (( restored_rc != 0 )); then echo 'BROKEN BASELINE'; exit 1
elif (( mutated_runs == 0 || mutated_bad == 0 )); then echo 'INCONCLUSIVE'; exit 1
elif (( mutated_rc == 0 )); then echo 'NOT PROVEN'; exit 1
elif (( mutated_runs == 0 || mutated_bad == 0 )); then echo 'INCONCLUSIVE'; exit 1
else echo 'PROVEN'; exit 0; fi
