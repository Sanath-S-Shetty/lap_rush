@echo off
REM ============================================================
REM  Lap Rush - double-click this file to host the game.
REM  It sets everything up the first time, then gives you a link
REM  to send your friends. Keep the window open while you play.
REM ============================================================
title Lap Rush - hosting
cd /d "%~dp0"

echo.
echo   LAP RUSH - starting a game on this computer
echo   ==========================================
echo.

REM --- is Node.js installed? ---
where node >nul 2>nul
if errorlevel 1 (
  echo   Node.js is not installed, and the game needs it to run.
  echo.
  echo   1. Go to    https://nodejs.org
  echo   2. Download the big green "LTS" button and install it
  echo   3. Close this window and double-click this file again
  echo.
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do echo   Node.js %%v found.

REM --- first run? install the bits the game needs ---
if not exist "node_modules\" (
  echo.
  echo   First time setup - downloading what the game needs.
  echo   This takes a minute or two. It only happens once.
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo   Setup failed. Check you are online and try again.
    pause
    exit /b 1
  )
)

echo.
echo   Starting the game and opening a public link...
echo   (the first run also downloads the tunnel, about 30MB)
echo.
call npm run host

REM --- if we get here the server stopped ---
echo.
echo   The game has stopped.
pause
