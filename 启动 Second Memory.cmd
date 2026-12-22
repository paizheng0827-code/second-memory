@echo off
cd /d "%~dp0"
if exist "release-1.12.2\win-unpacked\Second Memory.exe" (
  start "" "release-1.12.2\win-unpacked\Second Memory.exe"
  exit /b 0
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Desktop app is not built. Run npm run build first.
  pause
  exit /b 1
)
start "" "node_modules\electron\dist\electron.exe" .
