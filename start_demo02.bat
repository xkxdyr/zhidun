@echo off
chcp 65001 >nul
set ROOT=D:\trea_projects\match_project\demo02

echo ===================================================
echo   demo02 项目启动器  (前端 Vite + 后端 FastAPI)
echo ===================================================

REM 前端依赖缺失时自动安装
if not exist "%ROOT%\reactProject\node_modules" (
    echo [前端] 未检测到 node_modules，正在执行 npm install ...
    pushd "%ROOT%\reactProject"
    call npm install
    popd
)

REM 后端：FastAPI + uvicorn (GPU / CUDA)
REM 先检查 2350 是否已被占用，避免重复启动冲突
set BACKEND_RUNNING=0
netstat -ano | findstr ":2350" | findstr LISTENING >nul
if %errorlevel%==0 (
    echo [后端] 端口 2350 已被占用，复用现有后端，不再重复启动
    set BACKEND_RUNNING=1
)
if %BACKEND_RUNNING%==0 (
    REM 崩溃自动重启看门狗放在独立脚本 start_backend.bat 中（内联 label/goto 在 cmd /k 下易解析失败）
    start "demo02-Backend" cmd /k "%ROOT%\start_backend.bat"
)

REM 前端：Vite dev server
start "demo02-Frontend" cmd /k "cd /d %ROOT%\reactProject && npm run dev"

echo.
echo 已启动（或复用）以下服务：
echo   后端 API  -^> http://localhost:2350   (接口文档: http://localhost:2350/docs)
echo   前端页面  -^> http://localhost:2300
echo.
echo 后端窗口已启用“崩溃自动重启”；如仍异常请查看 backend\backend.log
echo 关闭对应窗口即可停止该服务。此提示窗口将在 8 秒后自动关闭。
timeout /t 8 >nul
