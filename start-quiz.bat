@echo off
title The Great Christmas Quiz
cd /d "%~dp0"
if not exist node_modules (
  echo Installing for the first time, please wait...
  call npm install
)
start "" http://localhost:3000/host
node server.js
pause
