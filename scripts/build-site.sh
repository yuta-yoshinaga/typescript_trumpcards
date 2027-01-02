#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
out_arg=${1:-_site}
if [[ $out_arg = /* ]]; then
  out="$out_arg"
else
  out="$root/$out_arg"
fi

mkdir -p "$out"
rm -rf "$out/index.html" "$out/assets" "$out/images" "$out/sounds" "$out/css" "$out/js" "$out/dst"
"$root/node_modules/.bin/vite" build --config "$root/web/vite.config.mjs" --outDir "$out"
mkdir -p "$out/images" "$out/sounds"
find "$root/images" -maxdepth 1 -type f \( -name '*.png' -o -name '*.ico' \) -exec cp {} "$out/images/" \;
find "$root/web/go/frontend/public/sounds" -maxdepth 1 -type f \( -name '*.ogg' -o -name '*.mp3' \) -exec cp {} "$out/sounds/" \;
