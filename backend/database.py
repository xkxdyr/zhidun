"""数据库引擎和会话 — 连接池 + 健康检查 + 优雅关闭"""
import logging
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import text
from config import DATABASE_URL, DB_POOL_SIZE, DB_MAX_OVERFLOW, DB_POOL_RECYCLE

logger = logging.getLogger("database")

# 是否为 SQLite（SQLite 不支持 pool_size/max_overflow 参数）
_is_sqlite = "sqlite" in DATABASE_URL

_engine_kwargs: dict = {
    "echo": False,
    "pool_pre_ping": True,  # 连接前 ping 检测有效性
}
if not _is_sqlite:
    _engine_kwargs.update({
        "pool_size": DB_POOL_SIZE,
        "max_overflow": DB_MAX_OVERFLOW,
        "pool_recycle": DB_POOL_RECYCLE,
    })
    logger.info(f"数据库连接池: pool_size={DB_POOL_SIZE}, max_overflow={DB_MAX_OVERFLOW}")

engine = create_async_engine(DATABASE_URL, **_engine_kwargs)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    """FastAPI 依赖注入：提供异步数据库会话"""
    async with async_session() as session:
        try:
            yield session
        finally:
            await session.close()


async def health_check() -> bool:
    """数据库健康检查：执行简单查询确认连接可用"""
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            await conn.commit()
        return True
    except Exception as e:
        logger.error(f"数据库健康检查失败: {e}")
        return False


async def dispose_engine():
    """释放数据库连接池（用于优雅关闭）"""
    logger.info("正在关闭数据库连接池...")
    await engine.dispose()
    logger.info("数据库连接池已关闭")


async def init_db():
    """创建所有表 + 自动添加新列"""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # SQLite 不支持 IF NOT EXISTS for columns，用 try/except 兼容
        migrations = [
            "ALTER TABLE model_configs ADD COLUMN supports_vision INTEGER DEFAULT 0",
            "ALTER TABLE model_configs ADD COLUMN supports_audio INTEGER DEFAULT 0",
            "ALTER TABLE model_configs ADD COLUMN applicable_scenarios TEXT DEFAULT ''",
            "ALTER TABLE model_configs ADD COLUMN weight INTEGER DEFAULT 100",
            "ALTER TABLE model_configs ADD COLUMN auto_adjust INTEGER DEFAULT 0",
            # 邀请好友功能新增字段
            "ALTER TABLE users ADD COLUMN ref_code TEXT DEFAULT ''",
            "ALTER TABLE users ADD COLUMN referrer_id TEXT DEFAULT ''",
            "ALTER TABLE users ADD COLUMN invite_count INTEGER DEFAULT 0",
            # 校园排行榜功能新增表
            "CREATE TABLE IF NOT EXISTS campuses (id TEXT PRIMARY KEY, name TEXT UNIQUE, description TEXT DEFAULT '', cover_color TEXT DEFAULT '#4F6EF7', created_by TEXT DEFAULT '', member_count INTEGER DEFAULT 0, status TEXT DEFAULT 'active', created_at TEXT DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS campus_members (id TEXT PRIMARY KEY, campus_id TEXT, user_id TEXT, joined_at TEXT DEFAULT '', FOREIGN KEY (campus_id) REFERENCES campuses(id), FOREIGN KEY (user_id) REFERENCES users(id))",
            # 人脸安全检测模块新增列
            "ALTER TABLE vision_results ADD COLUMN face_count INTEGER DEFAULT 0",
            "ALTER TABLE vision_results ADD COLUMN face_bboxes_json TEXT DEFAULT '[]'",
            "ALTER TABLE vision_results ADD COLUMN is_verified BOOLEAN DEFAULT 0",
            "ALTER TABLE vision_results ADD COLUMN verified_confidence FLOAT DEFAULT 0.0",
            # 用户隔离字段
            "ALTER TABLE vision_results ADD COLUMN user_id TEXT DEFAULT 'default'",
        ]
        for sql in migrations:
            try:
                await conn.execute(text(sql))
            except Exception:
                pass  # 列已存在则跳过
