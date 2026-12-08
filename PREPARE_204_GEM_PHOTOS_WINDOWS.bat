@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (echo Install Node.js from https://nodejs.org/ & pause & exit /b 1)
echo Preparing distinct Wikimedia Commons image candidates for 204 gem varieties.
echo Requires Internet. Owner review required before publication.
node scripts\prepare-204-photos.js
pause
