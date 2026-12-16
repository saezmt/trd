@echo off
REM Escribir de nuevo - doble clic para abrir la aplicacion
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py servidor.py
) else (
  python servidor.py
)
if errorlevel 1 echo Si no se abre, instale Python 3 desde https://www.python.org/downloads/
pause
