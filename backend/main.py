"""智盾反诈 — FastAPI 应用入口"""
import os
import time as _time
import uuid as _uuid
import logging
import traceback
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from jose import jwt

from config import CORS_ORIGINS, SECRET_KEY, ALGORITHM, LOG_LEVEL, SERVER_PORT, AI_REQUEST_TIMEOUT
from database import init_db, async_session, health_check, dispose_engine
from seed import seed_all

# ---- 结构化日志 ----
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("app")

# 导入所有模型（确保 Base.metadata 注册）
from models import *  # noqa: F401,F403

# 导入所有路由
from routers.auth import router as auth_router
from routers.user import router as user_router
from routers.knowledge import router as knowledge_router
from routers.interaction import router as interaction_router
from routers.admin import router as admin_router
from routers.notification import router as notification_router, admin_router as admin_notification_router
from routers.detect import router as detect_router
from routers.shop import router as shop_router
from routers.invite import router as invite_router
from routers.campus import router as campus_router, admin_router as campus_admin_router
from routers.vision import router as vision_router



@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期：启动时建表 + 种子数据；关闭时释放资源"""
    logger.info("正在初始化数据库...")
    await init_db()
    await seed_all()
    logger.info(f"应用启动完成，端口: {SERVER_PORT}")
    yield
    # 优雅关闭
    logger.info("正在关闭应用...")
    await dispose_engine()
    logger.info("应用已关闭")


app = FastAPI(
    title="智盾反诈 API",
    description="反诈教育平台后端服务",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---- 请求耗时中间件 ----
@app.middleware("http")
async def request_timing(request: Request, call_next):
    """记录每个请求的耗时和状态码"""
    request_id = _uuid.uuid4().hex[:8]
    request.state.request_id = request_id
    start = _time.time()
    response = await call_next(request)
    elapsed_ms = round((_time.time() - start) * 1000)
    # 跳过健康检查的日志噪音
    if request.url.path not in ("/api/health", "/"):
        logger.info(
            f"[{request_id}] {request.method} {request.url.path} "
            f"→ {response.status_code} ({elapsed_ms}ms)"
        )
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Response-Time-Ms"] = str(elapsed_ms)
    return response


@app.middleware("http")
async def admin_operation_logger(request: Request, call_next):
    """管理员操作日志中间件：记录 admin 路径下的写操作"""
    response = await call_next(request)

    path = request.url.path
    if (path.startswith("/api/admin/")
        and request.method in ("POST", "PUT", "DELETE", "PATCH")
        and not path.endswith("/logs")
        and 200 <= response.status_code < 300):

        try:
            from models.management import OperationLog
            from models.user import gen_id

            auth = request.headers.get("authorization", "")
            admin_id = ""
            admin_name = "未知"
            if auth.startswith("Bearer "):
                token = auth[7:]
                payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
                admin_id = payload.get("user_id", "")
                admin_name = payload.get("nickname", "未知")

            action_map = {
                "POST": "创建",
                "PUT": "更新",
                "DELETE": "删除",
                "PATCH": "修改",
            }
            action = action_map.get(request.method, "操作")

            path_parts = path.replace("/api/admin/", "").split("/")
            target = path_parts[0] if path_parts and path_parts[0] else "未知"

            detail = f"{admin_name} {action}了 {target} 模块"

            async with async_session() as db:
                db.add(OperationLog(
                    id=gen_id(),
                    operator_id=admin_id,
                    operator_name=admin_name,
                    action=action,
                    target=target,
                    detail=detail,
                    ip=request.client.host if request.client else "127.0.0.1",
                    created_at=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
                ))
                await db.commit()
        except Exception:
            pass  # 日志记录失败不影响实际响应

    return response


# 注册路由
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(knowledge_router)
app.include_router(interaction_router)
app.include_router(admin_router)
app.include_router(notification_router)
app.include_router(admin_notification_router)
app.include_router(detect_router)
app.include_router(invite_router)
app.include_router(campus_router)
app.include_router(campus_admin_router)
app.include_router(shop_router)
app.include_router(vision_router)


# 挂载文件上传目录作为静态资源
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

# 挂载模型产出目录（训练图、ONNX 等）作为静态资源
VISION_MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "vision_models")
os.makedirs(VISION_MODELS_DIR, exist_ok=True)
app.mount("/vision_models", StaticFiles(directory=VISION_MODELS_DIR), name="vision_models")


@app.get("/")
async def root():
    return {"service": "智盾反诈 API", "version": "1.0.0", "status": "running"}


@app.get("/api/health")
async def health():
    """健康检查：验证数据库连接"""
    db_ok = await health_check()
    status_code = 200 if db_ok else 503
    return JSONResponse(
        status_code=status_code,
        content={
            "status": "ok" if db_ok else "degraded",
            "database": "connected" if db_ok else "disconnected",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """全局异常处理：记录完整 traceback 便于排障"""
    request_id = getattr(request.state, "request_id", "unknown")
    tb = traceback.format_exc()
    logger.error(f"[{request_id}] 未捕获异常 {request.method} {request.url.path}:\n{tb}")
    return JSONResponse(
        status_code=500,
        content={"detail": f"{type(exc).__name__}: {str(exc)[:300]}"},
        headers={"X-Request-ID": request_id},
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=SERVER_PORT, reload=True)
