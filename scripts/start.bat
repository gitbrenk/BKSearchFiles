@echo off
REM Start the BKSearchFiles dev server

setlocal enabledelayedexpansion
set "PROJECT_ROOT=%~dp0.."
cd /d "%PROJECT_ROOT%"

set "PID_FILE=%PROJECT_ROOT%\.dev-server.pid"

REM Kill any existing dev server
if exist "%PID_FILE%" (
  set /p OLD_PID=<"%PID_FILE%"
  tasklist | find /i "node.exe" >nul
  if !errorlevel! equ 0 (
    echo Stopping existing dev server...
    taskkill /pid !OLD_PID! /f /t >nul 2>&1
    timeout /t 1 /nobreak >nul
  )
  del /q "%PID_FILE%" >nul 2>&1
)

echo Starting BKSearchFiles dev server...
start "BKSearchFiles Dev Server" npm run dev
REM Note: Can't reliably capture PID in batch, but the process name is identifiable
echo Dev server started
echo Open http://127.0.0.1:3000 in your browser
