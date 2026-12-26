@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" echo Run Private-Console.cmd first.
".venv\Scripts\python.exe" manage.py simulate
pause
