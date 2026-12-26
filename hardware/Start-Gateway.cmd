@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" py -3.12 -m venv .venv
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto fail
echo Read-only USB preview. Default is the new sketch at 115200 baud.
set /p com=Enter COM number (for example 4):
set com | findstr /i /r /x "com=[0-9][0-9]*" >nul || goto fail
".venv\Scripts\python.exe" gateway.py --usb "COM%com%"
:fail
pause
