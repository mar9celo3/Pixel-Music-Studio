@echo off
chcp 65001 >nul
setlocal
title PIXEL MUSIC STUDIO — Servidor Local

cd /d "%~dp0"

echo ========================================================
echo    PIXEL MUSIC STUDIO — Iniciando en modo local...
echo ========================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] No se encontro Node.js en tu equipo.
  echo.
  echo Descarga e instala Node.js LTS desde:
  echo   https://nodejs.org
  echo.
  echo Luego vuelve a hacer doble clic en INICIAR.bat.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\.bin\tsx.cmd" (
  echo Instalando dependencias por primera vez ^(puede tardar 1-2 minutos^)...
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo Reintentando instalacion con --legacy-peer-deps...
    echo.
    call npm install --legacy-peer-deps
    if errorlevel 1 (
      echo.
      echo [ERROR] No se pudieron instalar las dependencias.
      pause
      exit /b 1
    )
  )
  echo.
)

where ffmpeg >nul 2>&1
if errorlevel 1 (
  echo [AVISO] FFmpeg local no detectado ^(opcional para GPU AMD AMF^).
  echo         Para activar exportacion con tu GPU AMD Radeon en Windows, instala FFmpeg:
  echo           winget install Gyan.FFmpeg
  echo         y vuelve a abrir INICIAR.bat.
  echo         ^(El modo WebCodecs GPU del navegador funcionara de todas formas.^)
  echo.
) else (
  echo [OK] FFmpeg local detectado ^(listo para aceleracion AMD AMF / GPU^).
  echo.
)

echo Abriendo PIXEL MUSIC STUDIO en http://localhost:3000 ...
echo ^(Manten esta ventana abierta mientras uses el estudio; cierrala para detenerlo^)
echo.

start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"
call npm run dev

if errorlevel 1 (
  echo.
  echo [ERROR] El servidor se detuvo con un error.
  pause
)
