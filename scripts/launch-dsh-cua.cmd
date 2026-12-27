@echo off
setlocal EnableExtensions DisableDelayedExpansion

set "RESOLVE_ONLY=0"
if /I "%~1"=="--resolve" set "RESOLVE_ONLY=1"
if /I "%~1"=="--dry-run" set "RESOLVE_ONLY=1"

set "LAUNCH_MODE="
set "LAUNCH_CMD="
set "LAUNCH_CLI="

rem 1. Explicit binary override (DSH_CUA_BIN).
if not "%DSH_CUA_BIN%"=="" (
  if not exist "%DSH_CUA_BIN%" (
    >&2 echo [dsh-computer-use] DSH_CUA_BIN points to a missing file: "%DSH_CUA_BIN%"
    exit /b 1
  )
  set "LAUNCH_MODE=BIN"
  set "LAUNCH_CMD=%DSH_CUA_BIN%"
  goto :dispatch
)

rem 2. Explicit desktop directory override (DSH_DESKTOP_DIR).
if not "%DSH_DESKTOP_DIR%"=="" (
  call :try_desktop_dir "%DSH_DESKTOP_DIR%"
  if defined LAUNCH_MODE goto :dispatch
  >&2 echo [dsh-computer-use] DSH_DESKTOP_DIR does not contain a valid DeepSeek Harness desktop installation: "%DSH_DESKTOP_DIR%"
  exit /b 1
)

rem 3. Standard Windows Desktop App locations.
if not "%LOCALAPPDATA%"=="" (
  call :try_desktop_dir "%LOCALAPPDATA%\Programs\DeepSeek Harness"
  if defined LAUNCH_MODE goto :dispatch
)
if not "%ProgramFiles%"=="" (
  call :try_desktop_dir "%ProgramFiles%\DeepSeek Harness"
  if defined LAUNCH_MODE goto :dispatch
)
if not "%ProgramFiles(x86)%"=="" (
  call :try_desktop_dir "%ProgramFiles(x86)%\DeepSeek Harness"
  if defined LAUNCH_MODE goto :dispatch
)

rem 4. PATH fallback (dsh.exe, then dsh.cmd).
for /f "delims=" %%I in ('where dsh.exe 2^>nul') do (
  if not defined LAUNCH_MODE (
    set "LAUNCH_MODE=BIN"
    set "LAUNCH_CMD=%%I"
  )
)
if defined LAUNCH_MODE goto :dispatch

for /f "delims=" %%I in ('where dsh.cmd 2^>nul') do (
  if not defined LAUNCH_MODE (
    set "LAUNCH_MODE=CMD"
    set "LAUNCH_CMD=%%I"
  )
)
if defined LAUNCH_MODE goto :dispatch

>&2 echo [dsh-computer-use] Could not locate DeepSeek Harness Desktop ^(^>= 0.4.0^) or dsh on PATH.
>&2 echo [dsh-computer-use] Install DeepSeek Harness Desktop or set DSH_DESKTOP_DIR / DSH_CUA_BIN.
exit /b 1

:try_desktop_dir
set "CANDIDATE_DIR=%~1"
set "CANDIDATE_EXE=%CANDIDATE_DIR%\DeepSeek Harness.exe"
set "CANDIDATE_ASAR=%CANDIDATE_DIR%\resources\app.asar"
set "CANDIDATE_CLI=%CANDIDATE_DIR%\resources\app.asar\dsh\node_modules\@deepseek-ai\dsh-desktop-host\lib\cli.js"
set "CANDIDATE_CMD=%CANDIDATE_DIR%\resources\runtime\cli\bin\dsh.cmd"
if exist "%CANDIDATE_EXE%" (
  if exist "%CANDIDATE_ASAR%" (
    set "LAUNCH_MODE=ELECTRON"
    set "LAUNCH_CMD=%CANDIDATE_EXE%"
    set "LAUNCH_CLI=%CANDIDATE_CLI%"
    exit /b 0
  )
)
if exist "%CANDIDATE_CMD%" (
  set "LAUNCH_MODE=CMD"
  set "LAUNCH_CMD=%CANDIDATE_CMD%"
  exit /b 0
)
exit /b 0

:dispatch
if "%RESOLVE_ONLY%"=="1" (
  echo mode=%LAUNCH_MODE%
  echo command=%LAUNCH_CMD%
  if defined LAUNCH_CLI echo cli=%LAUNCH_CLI%
  exit /b 0
)

if "%LAUNCH_MODE%"=="ELECTRON" (
  set "ELECTRON_RUN_AS_NODE=1"
  "%LAUNCH_CMD%" --expose-internals "%LAUNCH_CLI%" --profile cua-mcp %*
  exit /b %errorlevel%
)

if "%LAUNCH_MODE%"=="CMD" (
  call "%LAUNCH_CMD%" --profile cua-mcp %*
  exit /b %errorlevel%
)

"%LAUNCH_CMD%" --profile cua-mcp %*
exit /b %errorlevel%
