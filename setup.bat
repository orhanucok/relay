@echo off
title Relay Setup Wizard
echo =========================================
echo       Relay Setup Wizard Starting...
echo =========================================
echo.
echo Installing dependencies and building...
call npm install
echo.
call npm run init
echo.
pause
