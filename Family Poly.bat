@echo off
chcp 65001 >nul
title Family Poly
rem pushd permite abrirlo tambien desde una carpeta de red o de WSL.
pushd "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Falta Node.js, el motor del juego. Es gratuito.
  echo   Instala la version LTS desde https://nodejs.org y vuelve a abrir este archivo.
  echo.
  pause
  exit /b 1
)

if not exist "dist\server.mjs" (
  echo.
  echo   El juego aun no esta compilado. En la carpeta del proyecto ejecuta:
  echo     npm ci
  echo     npm run build
  echo.
  pause
  popd
  exit /b 1
)

node --disable-warning=ExperimentalWarning "dist\server.mjs" --abrir
if errorlevel 1 pause
popd
