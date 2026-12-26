@echo off
chcp 65001 >nul
title Divine AI - acesso ao PC
cd /d "%~dp0"
py -3 --version >nul 2>&1
if not errorlevel 1 (
  py -3 divine_pc.py %*
  goto fim
)
python --version >nul 2>&1
if not errorlevel 1 (
  python divine_pc.py %*
  goto fim
)
echo Falta o Python. Instale em https://www.python.org/downloads/
echo Marque "Add python.exe to PATH" na instalacao e abra este arquivo de novo.
start "" https://www.python.org/downloads/
:fim
pause
