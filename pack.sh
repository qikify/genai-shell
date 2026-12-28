#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist
for kind in trial full imgh-pro; do
  case $kind in
    imgh-pro) zip="$PWD/dist/imgh-pro.zip" ;;
    *) zip="$PWD/dist/imagenhub-$kind.zip" ;;
  esac
  rm -f "${zip:?}"
  (cd core && zip -qrDX "$zip" .)
  (cd "$kind" && zip -qrDX "$zip" .)
done
