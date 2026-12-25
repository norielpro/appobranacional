@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Instala la version LTS desde https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules\.bin\tailwindcss.cmd" (
  echo Instalando dependencias del proyecto...
  call npm install --no-package-lock
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call npm run admin:build
if errorlevel 1 (
  echo No se pudieron generar los estilos del panel.
  pause
  exit /b 1
)
start "" http://127.0.0.1:4179
node admin/server.mjs
pause
