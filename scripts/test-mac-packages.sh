#!/bin/bash
set -euo pipefail
arch=${1:?Expected architecture}
version=$(node -p "require('./package.json').version")
base="Second-Memory-$version-mac-$arch"
out="$PWD/release-$version"
work=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/sm-mac.XXXXXXXX")
mount="$work/volume"
mkdir -p "$mount" "$work/Applications"
ditto -x -k "$out/$base.zip" "$work/zip"
zipapp="$work/zip/Second Memory.app"
/bin/bash scripts/verify-mac.sh "$zipapp" "$arch"
hdiutil verify "$out/$base.dmg"
hdiutil attach "$out/$base.dmg" -readonly -nobrowse -mountpoint "$mount"
trap 'hdiutil detach "$mount"' EXIT
installed="$work/Applications/Second Memory.app"
ditto "$mount/Second Memory.app" "$installed"
hdiutil detach "$mount"
trap - EXIT
/bin/bash scripts/verify-mac.sh "$installed" "$arch"
for file in "MacOS/Second Memory" Resources/app.asar Resources/dictionary.db; do
  cmp "$zipapp/Contents/$file" "$installed/Contents/$file"
done
if [[ "$arch" == arm64 && "$(uname -m)" == arm64 ]]; then
  node tests/electron-dictionary-check.js --packaged "$installed"
  swift tests/mac-window.swift "$installed" "$work/Profile"
fi
cd "$out"
shasum -a 256 "$base.dmg" "$base.zip" > SHA256SUMS.txt
shasum -a 256 -c SHA256SUMS.txt
