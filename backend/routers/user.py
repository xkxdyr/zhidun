"""用户信息、徽章、积分路由"""
import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from jose import jwt, JWTError
from database import get_db
from models.user import User, Badge, UserBadge, PointsRecord
from models.interaction import ChatMessage, ChatSession, Report
from models.knowledge import Scenario, FraudType
from schemas import UserInfo, UserUpdate, PointsRecordResponse, ApiResponse, PaginatedResponse
from config import SECRET_KEY, ALGORITHM


async def _verify_user(authorization: str = Header(None)) -> str:
    """验证用户 token，返回 user_id"""
    if not authorization:
        raise HTTPException(status_code=401, detail="未提供认证信息")
    try:
        token = authorization.replace("Bearer ", "")
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="token 无效或已过期")
    user_id = payload.get("sub", "")
    if not user_id:
        raise HTTPException(status_code=401, detail="token 无效")
    return user_id

router = APIRouter(prefix="/api/user", tags=["user"])


async def get_user(db: AsyncSession, user_id: str) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    return user


def serialize_user(user: User, badges: list[dict] = None) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "nickname": user.nickname,
        "avatar": user.avatar,
        "role": user.role,
        "status": user.status,
        "points": user.points,
        "level": user.level,
        "phone": user.phone,
        "email": user.email,
        "has_password": bool(user.password_hash),
        "ref_code": user.ref_code,
        "invite_count": user.invite_count,
        "streak_days": user.streak_days,
        "completed_scenarios": json.loads(user.completed_scenarios) if user.completed_scenarios else [],
        "reported_items": user.reported_items,
        "chat_messages_count": user.chat_messages_count,
        "knowledge_viewed": json.loads(user.knowledge_viewed) if user.knowledge_viewed else [],
        "badges": badges or [],
        "created_at": user.created_at,
        "last_login_at": user.last_login_at,
    }


@router.get("/profile/{user_id}", response_model=ApiResponse)
async def get_profile(user_id: str, db: AsyncSession = Depends(get_db)):
    user = await get_user(db, user_id)

    # 获取徽章
    badge_result = await db.execute(
        select(UserBadge, Badge).join(Badge, UserBadge.badge_id == Badge.id)
        .where(UserBadge.user_id == user_id)
    )
    badges = [
        {"id": b.id, "name": b.name, "description": b.description,
         "emoji": b.emoji, "condition_type": b.condition_type,
         "unlocked_at": ub.unlocked_at}
        for ub, b in badge_result
    ]

    return ApiResponse(data=serialize_user(user, badges))


@router.put("/profile/{user_id}", response_model=ApiResponse)
async def update_profile(user_id: str, data: UserUpdate, current_user_id: str = Depends(_verify_user), db: AsyncSession = Depends(get_db)):
    # 只能修改自己的资料
    if user_id != current_user_id:
        raise HTTPException(status_code=403, detail="无权修改他人资料")
    user = await get_user(db, user_id)
    if data.nickname is not None:
        user.nickname = data.nickname
    if data.avatar is not None:
        user.avatar = data.avatar
    if data.phone is not None:
        user.phone = data.phone
    if data.email is not None:
        user.email = data.email
    await db.commit()
    return ApiResponse(message="更新成功")


@router.get("/badges/{user_id}", response_model=ApiResponse)
async def get_user_badges(user_id: str, db: AsyncSession = Depends(get_db)):
    badge_result = await db.execute(
        select(UserBadge, Badge).join(Badge, UserBadge.badge_id == Badge.id)
        .where(UserBadge.user_id == user_id)
    )
    badges = [
        {"id": b.id, "name": b.name, "emoji": b.emoji,
         "description": b.description, "condition_type": b.condition_type,
         "unlocked_at": ub.unlocked_at}
        for ub, b in badge_result
    ]
    return ApiResponse(data=badges)


@router.get("/badges/all", response_model=ApiResponse)
async def get_all_badges(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Badge).order_by(Badge.sort_order))
    badges = [{"id": b.id, "name": b.name, "emoji": b.emoji,
               "description": b.description, "condition_type": b.condition_type,
               "condition_value": b.condition_value}
              for b in result.scalars()]
    return ApiResponse(data=badges)


@router.get("/points/{user_id}", response_model=ApiResponse)
async def get_points_records(
    user_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    # 总数
    count_result = await db.execute(
        select(func.count()).select_from(PointsRecord).where(PointsRecord.user_id == user_id)
    )
    total = count_result.scalar()

    # 分页
    result = await db.execute(
        select(PointsRecord)
        .where(PointsRecord.user_id == user_id)
        .order_by(PointsRecord.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    records = [
        {"id": r.id, "user_id": r.user_id, "amount": r.amount,
         "type": r.type, "description": r.description, "created_at": r.created_at}
        for r in result.scalars()
    ]
    return ApiResponse(data={"list": records, "total": total, "page": page, "page_size": page_size})


@router.get("/leaderboard", response_model=ApiResponse)
async def get_leaderboard(
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(User).where(User.status == "active").order_by(User.points.desc()).limit(limit)
    )
    users = result.scalars().all()

    entries = []
    for i, u in enumerate(users):
        completed = json.loads(u.completed_scenarios) if u.completed_scenarios else []
        entries.append({
            "rank": i + 1,
            "user_id": u.id,
            "username": u.nickname or u.username,
            "avatar": u.avatar,
            "points": u.points,
            "level": u.level,
            "completed_scenarios": len(completed),
            "reports": u.reported_items,
        })

    return ApiResponse(data=entries)


@router.get("/dashboard/{user_id}", response_model=ApiResponse)
async def get_dashboard(user_id: str, db: AsyncSession = Depends(get_db)):
    """获取用户首页数据"""
    user = await get_user(db, user_id)

    # 通过 ChatSession 关联统计聊天数
    result = await db.execute(
        select(func.count()).select_from(ChatMessage)
        .join(ChatSession, ChatMessage.session_id == ChatSession.id)
        .where(ChatSession.user_id == user_id, ChatMessage.role == "user")
    )
    chat_count = result.scalar()

    result = await db.execute(
        select(func.count()).select_from(Report).where(Report.user_id == user_id)
    )
    report_count = result.scalar()

    completed = json.loads(user.completed_scenarios) if user.completed_scenarios else []

    # 获取活动中的情景模拟总数
    result = await db.execute(
        select(func.count()).select_from(Scenario).where(Scenario.status == "active")
    )
    total_scenarios = result.scalar()

    # 获取勋章
    badge_result = await db.execute(
        select(UserBadge, Badge).join(Badge, UserBadge.badge_id == Badge.id)
        .where(UserBadge.user_id == user_id)
    )
    badges = [{"id": b.id, "name": b.name, "emoji": b.emoji,
               "description": b.description} for _, b in badge_result]

    # 获取欺诈类型总数
    result = await db.execute(
        select(func.count()).select_from(FraudType).where(FraudType.status == "active")
    )
    total_fraud_types = result.scalar()

    knowledge_viewed = json.loads(user.knowledge_viewed) if user.knowledge_viewed else []

    return ApiResponse(data={
        "user": serialize_user(user, badges),
        "stats": {
            "chat_count": chat_count,
            "report_count": report_count,
            "completed_scenarios": len(completed),
            "total_scenarios": total_scenarios,
            "total_fraud_types": total_fraud_types,
            "knowledge_viewed": len(knowledge_viewed),
            "streak_days": user.streak_days,
        }
    })
