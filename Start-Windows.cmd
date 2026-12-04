@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel% equ 0 (
  py -3 -m ocs.server
) else (
  python -m ocs.server
)
if errorlevel 1 (
  echo Python 3.9 or newer is required. If installed, see the error above.
  pause
)
