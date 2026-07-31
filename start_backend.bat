@echo off
chcp 65001 >nul
cd /d D:\trea_projects\match_project\demo02\backend

REM 崩溃自动重启看门狗：后端进程退出后 3 秒自动拉起，避免“截取/采集”功能全废
:restart
python -m uvicorn main:app --host 0.0.0.0 --port 2350 --reload > backend.log 2>&1
echo [demo02] 后端进程异常退出，3 秒后自动重启 ...
timeout /t 3 /nobreak >nul
goto restart
