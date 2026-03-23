@echo off
cd /d "%~dp0"
if exist "dist\EconGraphMaker.exe" (
	start "" "dist\EconGraphMaker.exe"
	exit /b 0
)

py app.py
if errorlevel 1 python app.py
pause