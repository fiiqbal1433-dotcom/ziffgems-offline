@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Node.js not found. Install the current LTS Node.js from https://nodejs.org/
 pause
 exit /b 1
)
if not exist "server\.owner-auth.json" (
 echo FIRST RUN: creating a secure owner password.
 node scripts\setup-owner.js
 if errorlevel 1 (pause & exit /b 1)
 echo Copy the owner password displayed above before continuing.
 pause
)
echo Starting ZIFF GEMS. Open http://localhost:3000
node server\server.js
if errorlevel 1 pause
endlocal
