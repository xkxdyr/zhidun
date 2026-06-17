"""校园排行榜相关路由"""
import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from database import get_db
from models.user import User, Campus, CampusMember
from models.interaction import ChatMessage, ChatSession
from schemas import CampusCreate, CampusUpdate, CampusInfo, ApiResponse
from routers.user import _verify_user
from routers.admin import _require_admin

router = APIRouter(prefix="/api/campus", tags=["campus"])

now = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


# ==================== 管理员接口 ====================

admin_router = APIRouter(prefix="/api/admin/campuses", tags=["admin-campus"])


@admin_router.post("", response_model=ApiResponse)
async def create_campus(
    data: CampusCreate,
    admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db),
):
    """管理员创建校园"""
    # 检查名称是否已存在
    existing = await db.execute(select(Campus).where(Campus.name == data.name))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="校园名称已存在")

    campus = Campus(
        name=data.name,
        description=data.description,
        cover_color=data.cover_color,
        created_by="admin",
        status="active",
        created_at=now(),
    )
    db.add(campus)
    await db.commit()
    return ApiResponse(message="校园创建成功", data={
        "id": campus.id,
        "name": campus.name,
        "description": campus.description,
        "cover_color": campus.cover_color,
        "member_count": campus.member_count,
        "status": campus.status,
        "created_at": campus.created_at,
    })


@admin_router.get("", response_model=ApiResponse)
async def list_campuses(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db),
):
    """管理员查看所有校园列表"""
    # 总数
    count_result = await db.execute(select(func.count()).select_from(Campus))
    total = count_result.scalar()

    result = await db.execute(
        select(Campus)
        .order_by(Campus.member_count.desc(), Campus.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    campuses = result.scalars().all()

    data = [{
        "id": c.id,
        "name": c.name,
        "description": c.description,
        "cover_color": c.cover_color,
        "created_by": c.created_by,
        "member_count": c.member_count,
        "status": c.status,
        "created_at": c.created_at,
    } for c in campuses]

    return ApiResponse(data={"list": data, "total": total, "page": page, "page_size": page_size})


@admin_router.put("/{campus_id}", response_model=ApiResponse)
async def update_campus(
    campus_id: str,
    data: CampusUpdate,
    admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db),
):
    """管理员更新校园信息"""
    result = await db.execute(select(Campus).where(Campus.id == campus_id))
    campus = result.scalar_one_or_none()
    if not campus:
        raise HTTPException(status_code=404, detail="校园不存在")

    if data.name is not None:
        # 检查名称唯一性
        dup = await db.execute(select(Campus).where(Campus.name == data.name, Campus.id != campus_id))
        if dup.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="校园名称已存在")
        campus.name = data.name
    if data.description is not None:
        campus.description = data.description
    if data.cover_color is not None:
        campus.cover_color = data.cover_color
    if data.status is not None:
        campus.status = data.status

    await db.commit()
    return ApiResponse(message="更新成功")


@admin_router.delete("/{campus_id}", response_model=ApiResponse)
async def delete_campus(
    campus_id: str,
    admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db),
):
    """管理员删除校园"""
    result = await db.execute(select(Campus).where(Campus.id == campus_id))
    campus = result.scalar_one_or_none()
    if not campus:
        raise HTTPException(status_code=404, detail="校园不存在")

    await db.delete(campus)
    await db.commit()
    return ApiResponse(message="删除成功")


# ==================== 用户接口 ====================

@router.get("/search", response_model=ApiResponse)
async def search_campuses(
    q: str = Query("", description="搜索关键词"),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """用户搜索校园"""
    query = select(Campus).where(Campus.status == "active")
    if q:
        query = query.where(Campus.name.contains(q))
    query = query.order_by(Campus.member_count.desc()).limit(limit)

    result = await db.execute(query)
    campuses = result.scalars().all()

    data = [{
        "id": c.id,
        "name": c.name,
        "description": c.description,
        "cover_color": c.cover_color,
        "member_count": c.member_count,
        "created_at": c.created_at,
    } for c in campuses]

    return ApiResponse(data=data)


@router.get("/my-campus", response_model=ApiResponse)
async def get_my_campus(
    current_user_id: str = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """获取当前用户所在的校园"""
    result = await db.execute(
        select(CampusMember, Campus)
        .join(Campus, CampusMember.campus_id == Campus.id)
        .where(CampusMember.user_id == current_user_id)
    )
    row = result.first()
    if not row:
        return ApiResponse(data=None)

    cm, campus = row
    return ApiResponse(data={
        "campus": {
            "id": campus.id,
            "name": campus.name,
            "description": campus.description,
            "cover_color": campus.cover_color,
            "member_count": campus.member_count,
        },
        "joined_at": cm.joined_at,
    })


@router.post("/join/{campus_id}", response_model=ApiResponse)
async def join_campus(
    campus_id: str,
    current_user_id: str = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """用户加入校园"""
    # 检查校园是否存在
    result = await db.execute(select(Campus).where(Campus.id == campus_id, Campus.status == "active"))
    campus = result.scalar_one_or_none()
    if not campus:
        raise HTTPException(status_code=404, detail="校园不存在或已关闭")

    # 检查是否已加入
    existing = await db.execute(
        select(CampusMember).where(
            CampusMember.campus_id == campus_id,
            CampusMember.user_id == current_user_id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="您已加入该校园")

    # 如果用户已在其他校园，先退出
    old_member = await db.execute(
        select(CampusMember).where(CampusMember.user_id == current_user_id)
    )
    old = old_member.scalar_one_or_none()
    if old:
        # 减少旧校园成员数
        old_campus = await db.execute(select(Campus).where(Campus.id == old.campus_id))
        oc = old_campus.scalar_one_or_none()
        if oc:
            oc.member_count = max(0, oc.member_count - 1)
        await db.delete(old)

    # 加入新校园
    member = CampusMember(
        campus_id=campus_id,
        user_id=current_user_id,
        joined_at=now(),
    )
    campus.member_count += 1
    db.add(member)
    await db.commit()

    return ApiResponse(message="加入成功", data={
        "campus_id": campus.id,
        "campus_name": campus.name,
    })


@router.post("/leave", response_model=ApiResponse)
async def leave_campus(
    current_user_id: str = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """用户退出校园"""
    result = await db.execute(
        select(CampusMember).where(CampusMember.user_id == current_user_id)
    )
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=400, detail="您尚未加入任何校园")

    # 减少校园成员数
    campus_result = await db.execute(select(Campus).where(Campus.id == member.campus_id))
    campus = campus_result.scalar_one_or_none()
    if campus:
        campus.member_count = max(0, campus.member_count - 1)

    await db.delete(member)
    await db.commit()

    return ApiResponse(message="已退出校园")


@router.get("/{campus_id}/leaderboard", response_model=ApiResponse)
async def get_campus_leaderboard(
    campus_id: str,
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """获取校园内排行榜"""
    # 检查校园是否存在
    result = await db.execute(select(Campus).where(Campus.id == campus_id))
    campus = result.scalar_one_or_none()
    if not campus:
        raise HTTPException(status_code=404, detail="校园不存在")

    # 查询校园成员，按积分排名
    result = await db.execute(
        select(User, CampusMember)
        .join(CampusMember, CampusMember.user_id == User.id)
        .where(CampusMember.campus_id == campus_id, User.status == "active")
        .order_by(User.points.desc())
        .limit(limit)
    )
    rows = result.all()

    entries = []
    for i, (user, member) in enumerate(rows):
        completed = json.loads(user.completed_scenarios) if user.completed_scenarios else []
        entries.append({
            "rank": i + 1,
            "user_id": user.id,
            "username": user.nickname or user.username,
            "avatar": user.avatar,
            "points": user.points,
            "level": user.level,
            "completed_scenarios": len(completed),
            "reports": user.reported_items,
        })

    return ApiResponse(data={
        "campus": {
            "id": campus.id,
            "name": campus.name,
            "member_count": campus.member_count,
        },
        "leaderboard": entries,
    })
