@echo off
setlocal
cd /d "%~dp0"
if not exist "DrainWatch\index.html" goto broken
where py >nul 2>nul
if errorlevel 1 goto python
py -3 tools\monitor.py --map
if not errorlevel 1 exit /b 0
:python
where python >nul 2>nul
if errorlevel 1 goto file
python tools\monitor.py --map
if not errorlevel 1 exit /b 0
:file
start "" "https://drainwatch-network.flatpike129.chatgpt.site/#map"
exit /b 0
:broken
echo Please extract the entire project first.
pause
