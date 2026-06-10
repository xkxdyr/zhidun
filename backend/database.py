"""数据库引擎和会话"""
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import text
from config import DATABASE_URL

engine = create_async_engine(DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        try:
            yield session
        finally:
            await session.close()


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
        ]
        for sql in migrations:
            try:
                await conn.execute(text(sql))
            except Exception:
                pass  # 列已存在则跳过
