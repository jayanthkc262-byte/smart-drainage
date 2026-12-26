@echo off
setlocal
cd /d "%~dp0"
if not exist "DrainWatch\device.html" goto broken
where py >nul 2>nul
if errorlevel 1 goto file
py -3 tools\monitor.py
if not errorlevel 1 exit /b 0
:file
start "" "%CD%\DrainWatch\device.html"
exit /b 0
:broken
echo Please extract the entire project first.
pause
