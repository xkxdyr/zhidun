"""智盾反诈 — FastAPI 应用入口"""
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import CORS_ORIGINS
from database import init_db
from seed import seed_all

# 导入所有模型（确保 Base.metadata 注册）
from models import *  # noqa: F401,F403

# 导入所有路由
from routers.auth import router as auth_router
from routers.user import router as user_router
from routers.knowledge import router as knowledge_router
from routers.interaction import router as interaction_router
from routers.admin import router as admin_router
from routers.notification import router as notification_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期：启动时建表 + 初始化种子数据"""
    await init_db()
    await seed_all()
    yield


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

# 注册路由
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(knowledge_router)
app.include_router(interaction_router)
app.include_router(admin_router)
app.include_router(notification_router)


@app.get("/")
async def root():
    return {"service": "智盾反诈 API", "version": "1.0.0", "status": "running"}


@app.get("/api/health")
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
