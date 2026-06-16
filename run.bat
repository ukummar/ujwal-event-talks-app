@echo off
title BigQuery Release Pulse Server
echo ===================================================
echo   Starting BigQuery Release Pulse Web Application  
echo ===================================================

:: Ensure python virtual environment is set up
if not exist "venv\Scripts\activate.bat" (
    echo Error: Python virtual environment not found in venv\
    echo Please make sure the venv is created and packages are installed.
    pause
    exit /b 1
)

:: Start the browser in a separate thread
echo Launching web browser pointing to http://127.0.0.1:5000...
start "" "http://127.0.0.1:5000"

:: Activate the venv and start the server
echo Activating virtual environment and starting server...
call venv\Scripts\activate.bat
python app.py

pause
