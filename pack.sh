#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist
for kind in trial full; do
  zip="$PWD/dist/imagenhub-$kind.zip"
  rm -f "${zip:?}"
  (cd core && zip -qrDX "$zip" .)
  (cd "$kind" && zip -qrDX "$zip" .)
done
