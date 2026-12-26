@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 and reopen this file.
  pause
  exit /b 1
)
node station-watch.mjs 4
pause
