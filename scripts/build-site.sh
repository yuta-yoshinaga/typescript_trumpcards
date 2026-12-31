#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
out_arg=${1:-_site}
if [[ $out_arg = /* ]]; then
  out="$out_arg"
else
  out="$root/$out_arg"
fi

if [[ ! -f "$root/dst/BlackJack.js" ]]; then
  echo 'Run npm run build before building the site.' >&2
  exit 1
fi

mkdir -p "$out"
rm -rf "$out/index.html" "$out/css" "$out/images" "$out/js" "$out/dst"
cp "$root/index.html" "$out/index.html"
cp -R "$root/css" "$root/images" "$root/js" "$out/"
mkdir -p "$out/dst"
find "$root/dst" -maxdepth 1 -type f -name '*.js' -exec cp {} "$out/dst/" \;
cp -R "$root/dst/lib" "$out/dst/lib"
