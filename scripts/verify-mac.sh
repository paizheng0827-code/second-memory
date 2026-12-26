#!/bin/bash
# Integrity, identity and distribution policy are three different checks.
set -euo pipefail
app=${1:?Pass the path to Second Memory.app}
case "${2:?Expected architecture}" in arm64) cpu=arm64 ;; x64) cpu=x86_64 ;; *) exit 2 ;; esac
bin="$app/Contents/MacOS/Second Memory"
test -x "$bin"
test -s "$app/Contents/Resources/app.asar"
test -s "$app/Contents/Resources/dictionary.db"
test -L "$app/Contents/Frameworks/Electron Framework.framework/Versions/Current"
test -f "$app/Contents/Frameworks/Electron Framework.framework/Electron Framework"
echo "Checking $app"
plutil -lint "$app/Contents/Info.plist"
lipo -verify_arch "$cpu" "$bin"
lipo -verify_arch "$cpu" "$app/Contents/Frameworks/Electron Framework.framework/Electron Framework"
codesign --verify --deep --strict --verbose=2 "$app"
identity=$(codesign -dv --verbose=4 "$app" 2>&1)
printf '%s\n' "$identity" | grep -E '^(Identifier|Format|TeamIdentifier|Signature|Authority)='
echo "MAC_INTEGRITY_OK $cpu"
if syspolicy_check distribution "$app"; then
  echo "MAC_DISTRIBUTION_OK"
elif grep -q '^Signature=adhoc' <<< "$identity"; then
  echo "::warning::Local test build only. Gatekeeper distribution assessment failed. This is not a notarized release."
  echo "MAC_LOCAL_TEST_ONLY"
else
  echo "Distribution assessment failed." >&2
  exit 1
fi
