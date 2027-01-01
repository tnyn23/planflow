@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-desktop-shortcut.ps1"
if errorlevel 1 (
    echo.
    echo [PlanFlow] Cai dat that bai. Vui long xem thong bao loi o tren.
    pause
    exit /b 1
)
echo.
pause
