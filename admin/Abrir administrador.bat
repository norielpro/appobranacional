@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Instala la version LTS desde https://nodejs.org/
  pause
  exit /b 1
)
start "" http://127.0.0.1:4179
node admin/server.mjs
pause
