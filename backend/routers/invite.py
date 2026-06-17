"""邀请好友路由"""
import secrets
import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Header, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from jose import jwt, JWTError
from database import get_db
from models.user import User, PointsRecord
from schemas import InviteInfo, InviteStatsResponse, ApiResponse
from config import SECRET_KEY, ALGORITHM

INVITE_POINTS_REWARD = 30  # 邀请成功后双方各得积分

router = APIRouter(prefix="/api/invite", tags=["invite"])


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


def _generate_ref_code() -> str:
    """生成 8 位唯一邀请码"""
    return secrets.token_hex(4).upper()  # 8 characters


async def _get_user(db: AsyncSession, user_id: str) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    return user


@router.get("/my-code", response_model=ApiResponse)
async def get_invite_code(
    user_id: str = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """获取当前用户的邀请码和邀请统计"""
    user = await _get_user(db, user_id)

    # 如果没有邀请码，自动生成
    if not user.ref_code:
        # 保证唯一
        for _ in range(100):
            code = _generate_ref_code()
            existing = await db.execute(
                select(User).where(User.ref_code == code)
            )
            if not existing.scalar_one_or_none():
                user.ref_code = code
                break
        await db.commit()
        await db.refresh(user)

    # 计算邀请获得的总积分
    invite_points = user.invite_count * INVITE_POINTS_REWARD

    # 获取最近邀请的用户
    invited_result = await db.execute(
        select(User)
        .where(User.referrer_id == user_id)
        .order_by(User.created_at.desc())
        .limit(20)
    )
    invited_users = [
        {
            "id": u.id,
            "username": u.nickname or u.username,
            "avatar": u.avatar,
            "created_at": u.created_at,
        }
        for u in invited_result.scalars()
    ]

    return ApiResponse(data={
        "ref_code": user.ref_code,
        "invite_count": user.invite_count,
        "total_points_earned": invite_points,
        "current_points": user.points,
        "invited_users": invited_users,
    })


@router.post("/redeem", response_model=ApiResponse)
async def redeem_invite_code(
    ref_code: str = Query(..., min_length=1, description="邀请码"),
    user_id: str = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """当前用户输入他人的邀请码，绑定邀请关系"""
    user = await _get_user(db, user_id)

    # 检查是否已被邀请过
    if user.referrer_id:
        raise HTTPException(status_code=400, detail="您已经被邀请过，不能重复绑定")

    # 不能邀请自己
    if user.ref_code == ref_code.strip().upper():
        raise HTTPException(status_code=400, detail="不能邀请自己")

    # 查找邀请人
    result = await db.execute(
        select(User).where(User.ref_code == ref_code.strip().upper())
    )
    inviter = result.scalar_one_or_none()
    if not inviter:
        raise HTTPException(status_code=404, detail="邀请码无效")

    if inviter.id == user_id:
        raise HTTPException(status_code=400, detail="不能邀请自己")

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    # 绑定邀请关系
    user.referrer_id = inviter.id

    # 双方各获得积分
    user.points = (user.points or 0) + INVITE_POINTS_REWARD
    inviter.points = (inviter.points or 0) + INVITE_POINTS_REWARD
    inviter.invite_count = (inviter.invite_count or 0) + 1

    # 记录积分流水
    db.add(PointsRecord(
        user_id=user_id,
        amount=INVITE_POINTS_REWARD,
        type="bonus",
        description=f"被 {inviter.nickname or inviter.username} 邀请，获得 {INVITE_POINTS_REWARD} 积分",
        created_at=now_str,
    ))
    db.add(PointsRecord(
        user_id=inviter.id,
        amount=INVITE_POINTS_REWARD,
        type="bonus",
        description=f"成功邀请 {user.nickname or user.username}，获得 {INVITE_POINTS_REWARD} 积分",
        created_at=now_str,
    ))

    await db.commit()

    return ApiResponse(
        message=f"成功绑定邀请关系！您和 {inviter.nickname or inviter.username} 各获得 {INVITE_POINTS_REWARD} 积分",
        data={
            "ref_code": ref_code.strip().upper(),
            "reward_points": INVITE_POINTS_REWARD,
            "inviter_name": inviter.nickname or inviter.username,
        }
    )


@router.get("/stats", response_model=ApiResponse)
async def get_invite_stats(
    user_id: str = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """获取邀请统计详情"""
    user = await _get_user(db, user_id)

    # 获取所有被邀请的用户
    invited_result = await db.execute(
        select(User)
        .where(User.referrer_id == user_id)
        .order_by(User.created_at.desc())
    )
    invited_users = [
        {
            "id": u.id,
            "username": u.nickname or u.username,
            "avatar": u.avatar,
            "points": u.points,
            "created_at": u.created_at,
        }
        for u in invited_result.scalars()
    ]

    return ApiResponse(data={
        "invite_count": user.invite_count,
        "total_points_earned": user.invite_count * INVITE_POINTS_REWARD,
        "invited_users": invited_users,
    })
