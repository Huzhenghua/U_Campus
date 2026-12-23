@echo off
setlocal
rem Mirror the client to a neutral local path, then launch Electron.
rem Reason: launching Electron directly inside the IDE-watched workspace folder
rem makes it exit immediately (see doc/mistake.md #14).
set "SRC=%~dp0."
set "DST=%LOCALAPPDATA%\UcampusApp"
set "EXE=%DST%\node_modules\electron\dist\electron.exe"

if "%LOCALAPPDATA%"=="" (
  echo [start] LOCALAPPDATA is not set.
  exit /b 1
)

echo [start] syncing client to %DST% ...
robocopy "%SRC%" "%DST%" /MIR /NFL /NDL /NJH /NJS /NP >nul 2>&1
if errorlevel 8 (
  echo [start] sync failed. If the client is already running, close it and retry.
  exit /b 1
)

if not exist "%EXE%" (
  echo [start] electron.exe not found: %EXE%
  echo [start] run "npm install" inside "%SRC%" first.
  exit /b 1
)

echo [start] launching client ...
start "" "%EXE%" "%DST%"
endlocal
