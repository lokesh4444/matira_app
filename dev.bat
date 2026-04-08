@echo off
echo ============================================
echo   MATIRA - Starting Dev Mode
echo ============================================
echo.

cd /d "%~dp0"

REM Install Python deps
if not exist "backend\.deps_installed" (
    echo Installing Python dependencies...
    cd /d "%~dp0backend"
    pip install -r requirements.txt -q
    echo. > .deps_installed
    cd /d "%~dp0"
)

REM Install Node deps
if not exist "frontend\matira-ui\node_modules" (
    echo Installing Node dependencies...
    cd "%~dp0frontend\matira-ui"
    call npm install
    cd "%~dp0"
)

echo.
echo Starting FastAPI backend on port 8000...
start "Matira Backend" cmd /k "cd /d %~dp0backend && python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload --timeout-keep-alive 75"

timeout /t 3 /nobreak >nul

echo Starting React frontend on port 5173...
echo.
echo ============================================
echo  Open browser at: http://localhost:5173
echo  API running at:  http://localhost:8000
echo  Mobile (WiFi):   http://YOUR_IP:5173
echo  Find IP: run  ipconfig  in CMD
echo ============================================
echo.

cd "%~dp0frontend\matira-ui"
call npm run dev -- --host
