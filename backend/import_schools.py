"""从教育部全国高等学校名单（截至2025年6月20日）批量导入学校到 campus 表"""
import asyncio
import re
import sys
from pathlib import Path

# 将 backend 目录加入路径
sys.path.insert(0, str(Path(__file__).parent))

from sqlalchemy import select, text
from database import async_session, engine, init_db
from models.user import Campus
from config import BASE_DIR

DATA_FILE = Path(__file__).parent / "schools_data.txt"


def parse_schools_data(text: str) -> list[dict]:
    """解析 schools_data.txt 中的学校数据
    
    每行格式: 学校名称|省份|城市|层次|备注
    """
    schools = []
    for line in text.strip().split("\n"):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split("|")
        if len(parts) < 3:
            print(f"  [SKIP] 格式不正确: {line[:80]}")
            continue
        name = parts[0].strip()
        province = parts[1].strip() if len(parts) > 1 else ""
        city = parts[2].strip() if len(parts) > 2 else ""
        level = parts[3].strip() if len(parts) > 3 else ""
        note = parts[4].strip() if len(parts) > 4 else ""

        if not name:
            continue

        # 构建描述：省份-城市 | 层次 | 备注
        desc_parts = []
        if province:
            desc_parts.append(province)
        if city and city != province:
            desc_parts.append(city)
        location = "-".join(desc_parts) if desc_parts else ""
        
        desc_extra = []
        if level:
            desc_extra.append(level)
        if note:
            desc_extra.append(note)
        extra = " | ".join(desc_extra)
        
        description = f"{location}  {extra}" if location else extra

        schools.append({
            "name": name,
            "description": description[:500],  # 截断到字段最大长度
        })

    return schools


async def import_schools():
    """主导入逻辑"""
    print("=" * 60)
    print("  全国高等学校名单批量导入工具")
    print("  数据来源: 教育部 (截至2025年6月20日)")
    print("=" * 60)

    # 初始化数据库表
    print("\n[1/3] 初始化数据库...")
    await init_db()

    # 读取数据文件
    print(f"\n[2/3] 读取数据文件: {DATA_FILE}")
    if not DATA_FILE.exists():
        print(f"  [ERROR] 数据文件不存在: {DATA_FILE}")
        print(f"  请先运行 generate_schools_data.py 生成数据文件")
        return

    raw_text = DATA_FILE.read_text(encoding="utf-8")
    schools = parse_schools_data(raw_text)
    print(f"  解析到 {len(schools)} 所学校")

    if not schools:
        print("  [ERROR] 未解析到任何学校数据")
        return

    # 导入数据库
    print(f"\n[3/3] 导入数据库...")
    async with async_session() as db:
        # 获取现有学校名称集合
        result = await db.execute(select(Campus.name))
        existing_names = set(result.scalars().all())
        print(f"  数据库中已有 {len(existing_names)} 所学校")

        inserted = 0
        skipped = 0
        batch = []
        batch_size = 100

        for s in schools:
            name = s["name"]
            if name in existing_names:
                skipped += 1
                continue

            campus = Campus(
                name=name,
                description=s["description"],
                cover_color="#4F6EF7",
                created_by="system",
                member_count=0,
                status="active",
            )
            batch.append(campus)
            existing_names.add(name)  # 避免同一批次内重复

            if len(batch) >= batch_size:
                db.add_all(batch)
                await db.commit()
                inserted += len(batch)
                print(f"  已导入 {inserted} 所...")
                batch = []

        # 处理剩余批次
        if batch:
            db.add_all(batch)
            await db.commit()
            inserted += len(batch)

        print(f"\n  导入完成: 新增 {inserted} 所, 跳过 {skipped} 所 (已存在)")
        print(f"  数据库中共 {len(existing_names)} 所学校")


async def main():
    try:
        await import_schools()
    except Exception as e:
        print(f"\n[ERROR] 导入失败: {e}")
        import traceback
        traceback.print_exc()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
