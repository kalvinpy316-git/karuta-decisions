@echo off
rem Double-click to start the Karuta Decision Dashboard. Close this window to stop it.
cd /d "%~dp0"
title Karuta Decision Dashboard
if not exist node_modules (
  echo First run: installing packages...
  call npm install
)
start "" http://localhost:3100
call npm run dev
