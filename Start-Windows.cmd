@echo off
cd /d "%~dp0"
py -3 -m ocs.server
if errorlevel 1 pause
