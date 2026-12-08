@echo off
cd /d "%~dp0"
node scripts\setup-owner.js --reset
pause
