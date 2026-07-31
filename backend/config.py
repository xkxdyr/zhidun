"""应用配置 — 支持 .env 覆盖 + 生产环境安全校验"""
import os
import sys
from pathlib import Path

# 尝试加载 .env（开发环境；生产环境通过系统环境变量注入）
try:
    from dotenv import load_dotenv
    _env_file = Path(__file__).parent / ".env"
    if _env_file.exists():
        load_dotenv(_env_file)
except ImportError:
    pass  # python-dotenv 未安装时静默跳过

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# ---- 数据库 ----
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite+aiosqlite:///{BASE_DIR}/data.db")
SYNC_DATABASE_URL = DATABASE_URL.replace("+aiosqlite", "")

# 连接池（仅对 PostgreSQL/MySQL 有效，SQLite 忽略）
DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "5"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "10"))
DB_POOL_RECYCLE = int(os.getenv("DB_POOL_RECYCLE", "3600"))  # 1 小时回收

# ---- JWT ----
_DEFAULT_SECRET_KEY = "shield-anti-fraud-secret-key-2024"
SECRET_KEY = os.getenv("SECRET_KEY", _DEFAULT_SECRET_KEY)
ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", str(60 * 24)))

# 生产环境安全检查：使用默认 SECRET_KEY 时发出警告
if SECRET_KEY == _DEFAULT_SECRET_KEY and not os.getenv("CI"):
    print("[WARNING] 在生产环境中使用默认 SECRET_KEY 存在安全风险！请设置 SECRET_KEY 环境变量。",
          file=sys.stderr)

# ---- CORS ----
_CORS_DEFAULT = [
    "http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173",
    "http://localhost:2300", "http://127.0.0.1:2300",  # React Vite
    "http://localhost:8080", "http://127.0.0.1:8080",  # UniApp H5
    "http://localhost:8081", "http://127.0.0.1:8081",
    "http://localhost:8082", "http://127.0.0.1:8082",
]
_cors_env = os.getenv("CORS_ORIGINS", "")
if _cors_env:
    CORS_ORIGINS = [o.strip() for o in _cors_env.split(",") if o.strip()]
else:
    CORS_ORIGINS = _CORS_DEFAULT

# ---- 服务器端口 ----
SERVER_PORT = int(os.getenv("SERVER_PORT", "2350"))

# ---- 积分规则 ----
POINTS_PER_CHAT = int(os.getenv("POINTS_PER_CHAT", "5"))
POINTS_PER_SCENARIO_BASE = int(os.getenv("POINTS_PER_SCENARIO_BASE", "50"))
POINTS_PER_REPORT = int(os.getenv("POINTS_PER_REPORT", "20"))
POINTS_PER_KNOWLEDGE_VIEW = int(os.getenv("POINTS_PER_KNOWLEDGE_VIEW", "10"))

# ---- 日志 ----
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()

# ---- AI 模型 ----
AI_REQUEST_TIMEOUT = float(os.getenv("AI_REQUEST_TIMEOUT", "30.0"))


