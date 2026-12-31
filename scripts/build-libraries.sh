#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dst="$root/dst/lib"
rm -rf "$dst"
mkdir -p "$dst/theme"
cp "$root/node_modules/jquery/dist/jquery.min.js" "$dst/jquery.min.js"
cp "$root/node_modules/bootstrap/dist/js/bootstrap.bundle.min.js" "$dst/bootstrap.bundle.min.js"
mapfile -t themes < <(sed -nE 's/.*<input type="radio"[^>]*value="([^"]+)".*/\1/p' "$root/index.html" | tr '[:upper:]' '[:lower:]' | sort -u)
if ((${#themes[@]} == 0)); then
  echo 'No theme radio inputs found in index.html.' >&2
  exit 1
fi
for theme in "${themes[@]}"; do
  source="$root/node_modules/bootswatch/dist/$theme/bootstrap.min.css"
  if [[ ! -f "$source" ]]; then
    echo "Missing Bootswatch theme: $source" >&2
    exit 1
  fi
  mkdir -p "$dst/theme/$theme"
  cp "$source" "$dst/theme/$theme/bootstrap.min.css"
done
