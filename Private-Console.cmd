@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto dependencies
py -3.12 -m venv .venv
if errorlevel 1 goto fail
:dependencies
if exist ".venv\ready.txt" goto run
".venv\Scripts\python.exe" -m pip install -r requirements.txt -r hardware\requirements.txt
if errorlevel 1 goto fail
echo Installed> ".venv\ready.txt"
:run
".venv\Scripts\python.exe" manage.py local
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check Python 3.12 with the Windows py launcher, internet on first run and port 8765.
pause
