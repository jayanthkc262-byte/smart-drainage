@echo off
setlocal
cd /d "%~dp0"
if not exist "DrainWatch\index.html" goto broken
if not exist "datasets\manifest.json" goto broken
if not exist "localhost.py" goto broken
if /i not "%~1"=="--server-only" (
  where code >nul 2>nul
  if not errorlevel 1 call code .
)
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" localhost.py
  goto done
)
py -3 -c "import sys, sqlite3; sys.exit(sys.version_info < (3,9))" >nul 2>nul
if not errorlevel 1 (
  py -3 localhost.py
  goto done
)
python -c "import sys, sqlite3; sys.exit(sys.version_info < (3,9))" >nul 2>nul
if not errorlevel 1 (
  python localhost.py
  goto done
)
echo Python 3.9 or later is needed for localhost. Python 3.12 is recommended.
echo For the standalone dashboard, open DrainWatch\index.html.
pause
exit /b 1
:broken
echo Extract the complete ZIP into a new folder before running this launcher.
pause
exit /b 1
:done
if errorlevel 1 (
  echo Read the message above. If port 8000 is busy, run py -3 localhost.py --port 8001
  pause
  exit /b 1
)
endlocal
