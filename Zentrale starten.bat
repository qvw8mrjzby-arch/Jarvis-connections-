@echo off
rem Startet die Zentrale: Daten sammeln und Verbindung zu Handy und iPad. Fenster offen lassen (minimieren geht).
title Jarvis Zentrale
cd /d "%~dp0"
set PY=%~dp0..\..\tools\.venv\Scripts\python.exe
if not exist "%PY%" set PY=python
start "Zentrale Daten" /min "%PY%" zentrale_daten.py --dauer
if not exist "%LOCALAPPDATA%\JarvisZentrale\sitzung.json" (
  echo Einmal anmelden, mit demselben Konto wie in der App.
  echo Das Passwort siehst du beim Tippen nicht, das ist normal.
  "%PY%" verbindung_pc.py --anmelden
)
echo Verbindung laeuft. Dieses Fenster offen lassen.
"%PY%" verbindung_pc.py
pause
