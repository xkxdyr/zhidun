"""应用配置"""
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# 数据库
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite+aiosqlite:///{BASE_DIR}/data.db")
SYNC_DATABASE_URL = DATABASE_URL.replace("+aiosqlite", "")

# JWT
SECRET_KEY = os.getenv("SECRET_KEY", "shield-anti-fraud-secret-key-2024")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24小时

# CORS
CORS_ORIGINS = ["http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173"]

# 积分规则
POINTS_PER_CHAT = 5
POINTS_PER_SCENARIO_BASE = 50
POINTS_PER_REPORT = 20
POINTS_PER_KNOWLEDGE_VIEW = 10
