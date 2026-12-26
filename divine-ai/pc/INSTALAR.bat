@echo off
chcp 65001 >nul
title Instalar Divine AI
if not exist "%~dp0python\python.exe" (
  echo Extraia o ZIP inteiro primeiro: botao direito nele, Extrair tudo.
  echo Depois abra o INSTALAR.bat da pasta extraida.
  pause
  exit /b 1
)
"%~dp0python\python.exe" -E -s "%~dp0divine_app.py" --instalar
if errorlevel 1 (
  echo A instalacao falhou. Feche a Divine AI, se estiver aberta, e tente de novo.
  pause
)
