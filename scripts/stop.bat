@echo off
REM Stop the BKSearchFiles dev server

setlocal enabledelayedexpansion
set "PROJECT_ROOT=%~dp0.."
set "PID_FILE=%PROJECT_ROOT%\.dev-server.pid"

REM Kill the Next.js dev server (node.exe process)
tasklist | find /i "node.exe" >nul
if !errorlevel! equ 0 (
  echo Stopping BKSearchFiles dev server...
  taskkill /f /im node.exe /t 2>nul
  echo Dev server stopped
) else (
  echo Dev server is not running
)

REM Clean up PID file
if exist "%PID_FILE%" del /q "%PID_FILE%" >nul 2>&1
