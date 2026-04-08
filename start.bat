@echo off
echo ============================================
echo   MATIRA Business App - Starting...
echo ============================================
echo.

cd /d "%~dp0"

python --version >nul 2>&1
if errorlevel 1 ( echo [ERROR] Python not found. Get from https://python.org & pause & exit )
node --version >nul 2>&1
if errorlevel 1 ( echo [ERROR] Node.js not found. Get from https://nodejs.org & pause & exit )

if exist "backend\client_secret.json.json" (
    rename "backend\client_secret.json.json" "client_secret.json"
    echo [OK] Fixed credentials filename
)

echo [1/3] Installing Python dependencies...
cd /d "%~dp0backend"
pip install -r requirements.txt -q
cd /d "%~dp0"
echo [OK] Python ready

if not exist "backend\static\index.html" (
    echo [2/3] Building React frontend - first time only...
    cd "%~dp0frontend\matira-ui"
    call npm install
    call npm run build
    if not exist "%~dp0backend\static" mkdir "%~dp0backend\static"
    xcopy /E /I /Y dist "%~dp0backend\static" >nul
    cd /d "%~dp0"
    echo [OK] React built
) else (
    echo [2/3] React already built - skipping
)

echo.
echo ============================================
echo  http://localhost:8000
echo  Press Ctrl+C to stop
echo ============================================
echo.

cd /d "%~dp0backend"
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
pause
