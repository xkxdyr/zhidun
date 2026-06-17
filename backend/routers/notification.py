"""通知路由 — 用户端 + 管理端"""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update, delete, or_
from database import get_db
from models.notification import Notification
from models.user import User
from schemas import ApiResponse
from routers.auth import _verify_token, _require_admin

router = APIRouter(prefix="/api/notifications", tags=["notifications"])
admin_router = APIRouter(prefix="/api/admin/notifications", tags=["admin-notifications"])


# ==================== 用户端 ====================

@router.get("", response_model=ApiResponse)
async def get_my_notifications(
    token_data: dict = Depends(_verify_token),
    page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    """获取当前用户的通知列表（含全体广播）"""
    user_id = token_data.get("sub", "")
    query = select(Notification).where(
        (Notification.user_id == user_id) | (Notification.user_id == "all")
    )
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(Notification.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": n.id, "title": n.title, "content": n.content, "type": n.type,
              "source": n.source, "link": n.link, "read": bool(n.read),
              "createdAt": n.created_at}
             for n in result.scalars()]
    return ApiResponse(data={"list": items, "total": total, "page": page, "page_size": page_size})


@router.get("/unread-count", response_model=ApiResponse)
async def get_unread_count(
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db)
):
    """获取未读通知数量"""
    user_id = token_data.get("sub", "")
    count = (await db.execute(
        select(func.count()).select_from(Notification)
        .where(((Notification.user_id == user_id) | (Notification.user_id == "all")) & (Notification.read == 0))
    )).scalar()
    return ApiResponse(data={"count": count})


@router.put("/{notification_id}/read", response_model=ApiResponse)
async def mark_notification_read(
    notification_id: str,
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db)
):
    """标记通知为已读"""
    await db.execute(
        update(Notification).where(Notification.id == notification_id).values(read=1)
    )
    await db.commit()
    return ApiResponse(message="已标记已读")


@router.put("/read-all", response_model=ApiResponse)
async def mark_all_read(
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db)
):
    """标记当前用户所有通知为已读"""
    user_id = token_data.get("sub", "")
    await db.execute(
        update(Notification)
        .where((Notification.user_id == user_id) | (Notification.user_id == "all"))
        .values(read=1)
    )
    await db.commit()
    return ApiResponse(message="已全部标记已读")


@router.delete("/{notification_id}", response_model=ApiResponse)
async def delete_notification(
    notification_id: str,
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db)
):
    """删除通知"""
    result = await db.execute(select(Notification).where(Notification.id == notification_id))
    n = result.scalar_one_or_none()
    if not n:
        raise HTTPException(status_code=404, detail="通知不存在")
    await db.delete(n)
    await db.commit()
    return ApiResponse(message="已删除")


# ==================== 管理端 ====================

@router.post("/broadcast", response_model=ApiResponse)
async def broadcast_notification(
    req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)
):
    """发布系统公告（全体用户可见）"""
    n = Notification(
        id=uuid.uuid4().hex[:12],
        user_id="all",
        title=req.get("title", ""),
        content=req.get("content", ""),
        type=req.get("type", "info"),
        source="admin",
        link=req.get("link", ""),
        read=0,
        created_at=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
    )
    db.add(n)
    await db.commit()
    return ApiResponse(data={"id": n.id}, message="公告发布成功")


@router.post("/send", response_model=ApiResponse)
async def send_notification_to_user(
    req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)
):
    """向指定用户发送通知"""
    target_user_id = req.get("user_id", "")
    if not target_user_id:
        raise HTTPException(status_code=400, detail="缺少 user_id")
    n = Notification(
        id=uuid.uuid4().hex[:12],
        user_id=target_user_id,
        title=req.get("title", ""),
        content=req.get("content", ""),
        type=req.get("type", "info"),
        source=req.get("source", "admin"),
        link=req.get("link", ""),
        read=0,
        created_at=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
    )
    db.add(n)
    await db.commit()
    return ApiResponse(data={"id": n.id}, message="通知发送成功")


# ==================== 管理端专属 API ====================

@admin_router.get("", response_model=ApiResponse)
async def admin_get_all_notifications(
    token_data: dict = Depends(_verify_token),
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    type: str = Query("", description="按类型筛选"),
    source: str = Query("", description="按来源筛选"),
    read: int = Query(-1, description="已读筛选: -1=全部, 0=未读, 1=已读"),
    keyword: str = Query("", description="标题/内容关键词搜索"),
    user_id: str = Query("", description="按用户ID筛选"),
    db: AsyncSession = Depends(get_db),
):
    """管理员查看所有通知列表（支持多条件筛选）"""
    conditions = []
    if type:
        conditions.append(Notification.type == type)
    if source:
        conditions.append(Notification.source == source)
    if read >= 0:
        conditions.append(Notification.read == read)
    if keyword:
        kw_pattern = f"%{keyword}%"
        conditions.append(
            or_(Notification.title.like(kw_pattern), Notification.content.like(kw_pattern))
        )
    if user_id:
        conditions.append(Notification.user_id == user_id)

    base_query = select(Notification)
    if conditions:
        base_query = base_query.where(*conditions)

    total = (await db.execute(select(func.count()).select_from(base_query.subquery()))).scalar()

    result = await db.execute(
        base_query.order_by(Notification.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    items = [{
        "id": n.id, "userId": n.user_id, "title": n.title, "content": n.content,
        "type": n.type, "source": n.source, "link": n.link, "read": n.read,
        "createdAt": n.created_at,
    } for n in result.scalars()]
    return ApiResponse(data={"list": items, "total": total or 0, "page": page, "page_size": page_size})


@admin_router.get("/stats", response_model=ApiResponse)
async def admin_get_notification_stats(
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db),
):
    """获取通知统计数据"""
    total_all = (await db.execute(select(func.count()).select_from(Notification))).scalar() or 0
    total_broadcast = (await db.execute(
        select(func.count()).select_from(Notification).where(Notification.user_id == "all")
    )).scalar() or 0
    total_directed = total_all - total_broadcast
    total_unread = (await db.execute(
        select(func.count()).select_from(Notification).where(Notification.read == 0)
    )).scalar() or 0
    total_read = total_all - total_unread

    # 今日新建数
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    total_today = (await db.execute(
        select(func.count()).select_from(Notification).where(Notification.created_at.like(f"{today}%"))
    )).scalar() or 0

    # 各类型数量
    type_counts = {}
    type_result = await db.execute(
        select(Notification.type, func.count()).group_by(Notification.type)
    )
    for t, c in type_result.all():
        type_counts[t] = c

    return ApiResponse(data={
        "total": total_all,
        "broadcast": total_broadcast,
        "directed": total_directed,
        "read": total_read,
        "unread": total_unread,
        "today": total_today,
        "typeCounts": type_counts,
    })


@admin_router.post("/batch-delete", response_model=ApiResponse)
async def admin_batch_delete_notifications(
    req: dict,
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db),
):
    """批量删除通知"""
    ids = req.get("ids", [])
    if not ids:
        raise HTTPException(status_code=400, detail="请提供要删除的通知ID列表")
    await db.execute(delete(Notification).where(Notification.id.in_(ids)))
    await db.commit()
    return ApiResponse(message=f"已删除 {len(ids)} 条通知")
