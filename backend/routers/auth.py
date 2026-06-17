"""认证路由"""
import json
import uuid
import random
import string
import secrets
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, Header, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from passlib.hash import bcrypt
from jose import jwt, JWTError
from database import get_db
from models.user import User, PointsRecord
from schemas import LoginRequest, RegisterRequest, GuestRegisterRequest, SetPasswordRequest, TokenResponse, UserInfo
from config import SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES

router = APIRouter(prefix="/api/auth", tags=["auth"])

ADJECTIVES = ["勇敢", "智慧", "冷静", "阳光", "快乐", "好奇", "温暖", "闪闪", "元气", "敏锐"]
NOUNS = ["熊猫", "小鹿", "海豚", "猫咪", "兔子", "狐狸", "松鼠", "鲸鱼", "飞鸟", "星星"]

INVITE_POINTS_REWARD = 30


def create_token(user_id: str, role: str, nickname: str = "") -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": user_id, "role": role, "nickname": nickname, "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user_id(token_data: dict) -> str:
    return token_data.get("sub", "")


def _verify_token(authorization: str = Header(None)) -> dict:
    """从 Header 中提取并验证 JWT token"""
    if not authorization:
        raise HTTPException(status_code=401, detail="未提供认证信息")
    try:
        token = authorization.replace("Bearer ", "")
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="token 无效或已过期")


async def _require_admin(
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db),
) -> User:
    """验证当前用户是否为管理员，返回 User 对象"""
    user_id = token_data.get("sub", "")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user or user.role not in ("admin", "super_admin"):
        raise HTTPException(status_code=403, detail="需要管理员权限")
    return user


@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.username == req.username))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    # 管理员必须使用密码登录
    if user.role in ("super_admin", "admin"):
        if not user.password_hash or not req.password:
            raise HTTPException(status_code=401, detail="管理员账号必须输入密码")
        if not bcrypt.verify(req.password, user.password_hash):
            raise HTTPException(status_code=401, detail="用户名或密码错误")

    # 普通用户：有密码则必须验证，无密码则无需验证（游客）
    elif user.password_hash:
        if not req.password or not bcrypt.verify(req.password, user.password_hash):
            raise HTTPException(status_code=401, detail="用户名或密码错误")

    if user.status == "banned":
        raise HTTPException(status_code=403, detail="账号已被禁用")

    # 更新最后登录时间 + 连续签到统计
    now = datetime.now(timezone.utc)
    now_str = now.strftime("%Y-%m-%d %H:%M:%S")
    if user.last_login_at:
        try:
            last_date = datetime.strptime(user.last_login_at[:10], "%Y-%m-%d").date()
            today = now.date()
            diff = (today - last_date).days
            if diff == 1:
                # 连续签到
                user.streak_days += 1
            elif diff > 1:
                # 中断，重置
                user.streak_days = 1
            # diff == 0: 同一天多次登录，不变
        except (ValueError, IndexError):
            user.streak_days = 1
    else:
        user.streak_days = 1
    user.last_login_at = now_str
    await db.commit()

    return TokenResponse(
        access_token=create_token(user.id, user.role, user.nickname),
        user=_serialize_user(user),
    )


@router.post("/register", response_model=TokenResponse)
async def register(req: RegisterRequest, db: AsyncSession = Depends(get_db)):
    # 检查用户名是否已存在
    result = await db.execute(select(User).where(User.username == req.username))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="用户名已存在")

    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    # 生成唯一邀请码
    new_ref_code = ""
    for _ in range(100):
        code = secrets.token_hex(4).upper()
        existing = await db.execute(select(User).where(User.ref_code == code))
        if not existing.scalar_one_or_none():
            new_ref_code = code
            break

    user = User(
        username=req.username,
        nickname=req.nickname or req.username,
        password_hash=bcrypt.hash(req.password),
        avatar=f"https://api.dicebear.com/7.x/avataaars/svg?seed={req.username}",
        ref_code=new_ref_code,
        created_at=now,
        last_login_at=now,
        streak_days=1,
    )

    # 处理邀请码绑定
    if req.ref_code.strip():
        ref = req.ref_code.strip().upper()
        if ref != new_ref_code:  # 不能邀请自己
            inviter_result = await db.execute(
                select(User).where(User.ref_code == ref)
            )
            inviter = inviter_result.scalar_one_or_none()
            if inviter:
                user.referrer_id = inviter.id
                user.points = (user.points or 0) + INVITE_POINTS_REWARD
                inviter.points = (inviter.points or 0) + INVITE_POINTS_REWARD
                inviter.invite_count = (inviter.invite_count or 0) + 1
                # 记录积分流水
                db.add(PointsRecord(
                    user_id=inviter.id,
                    amount=INVITE_POINTS_REWARD,
                    type="bonus",
                    description=f"成功邀请 {user.nickname}，获得 {INVITE_POINTS_REWARD} 积分",
                    created_at=now,
                ))

    db.add(user)
    await db.commit()
    await db.refresh(user)

    # 被邀请人的积分记录
    if user.referrer_id and user.points >= INVITE_POINTS_REWARD:
        db.add(PointsRecord(
            user_id=user.id,
            amount=INVITE_POINTS_REWARD,
            type="bonus",
            description=f"通过邀请码注册，获得 {INVITE_POINTS_REWARD} 积分",
            created_at=now,
        ))
        await db.commit()
        await db.refresh(user)

    return TokenResponse(
        access_token=create_token(user.id, user.role, user.nickname),
        user=_serialize_user(user),
    )


@router.post("/guest", response_model=TokenResponse)
async def guest_register(
    req: GuestRegisterRequest = GuestRegisterRequest(),
    ref_code: str = Query("", description="邀请码"),
    db: AsyncSession = Depends(get_db),
):
    """游客注册：自动生成用户名，无需密码"""
    # 生成唯一的游客用户名
    for _ in range(100):
        adj = random.choice(ADJECTIVES)
        noun = random.choice(NOUNS)
        suffix = ''.join(random.choices(string.digits, k=4))
        username = f"{adj}{noun}{suffix}"
        result = await db.execute(select(User).where(User.username == username))
        if not result.scalar_one_or_none():
            break

    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    # 生成唯一邀请码
    new_ref_code = ""
    for _ in range(100):
        code = secrets.token_hex(4).upper()
        existing = await db.execute(select(User).where(User.ref_code == code))
        if not existing.scalar_one_or_none():
            new_ref_code = code
            break

    user = User(
        username=username,
        nickname=username,
        password_hash="",  # 空密码
        avatar=f"https://api.dicebear.com/7.x/avataaars/svg?seed={username}",
        ref_code=new_ref_code,
        created_at=now,
        last_login_at=now,
        streak_days=1,
    )

    # 处理邀请码绑定
    if ref_code.strip():
        ref = ref_code.strip().upper()
        if ref != new_ref_code:
            inviter_result = await db.execute(
                select(User).where(User.ref_code == ref)
            )
            inviter = inviter_result.scalar_one_or_none()
            if inviter:
                user.referrer_id = inviter.id
                user.points = (user.points or 0) + INVITE_POINTS_REWARD
                inviter.points = (inviter.points or 0) + INVITE_POINTS_REWARD
                inviter.invite_count = (inviter.invite_count or 0) + 1
                db.add(PointsRecord(
                    user_id=inviter.id,
                    amount=INVITE_POINTS_REWARD,
                    type="bonus",
                    description=f"成功邀请 {user.nickname}，获得 {INVITE_POINTS_REWARD} 积分",
                    created_at=now,
                ))

    db.add(user)
    await db.commit()
    await db.refresh(user)

    if user.referrer_id and user.points >= INVITE_POINTS_REWARD:
        db.add(PointsRecord(
            user_id=user.id,
            amount=INVITE_POINTS_REWARD,
            type="bonus",
            description=f"通过邀请码注册，获得 {INVITE_POINTS_REWARD} 积分",
            created_at=now,
        ))
        await db.commit()
        await db.refresh(user)

    return TokenResponse(
        access_token=create_token(user.id, user.role, user.nickname),
        user=_serialize_user(user),
    )


@router.post("/set-password")
async def set_password(
    req: SetPasswordRequest,
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db),
):
    """为游客/无密码用户设置密码"""
    user_id = token_data.get("sub", "")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    user.password_hash = bcrypt.hash(req.password)
    await db.commit()
    return {"success": True, "message": "密码设置成功", "data": None}


CHECKIN_BASE_POINTS = 5       # 每日签到基础积分
CHECKIN_STREAK_BONUS = 2      # 每连续签到一天额外奖励
CHECKIN_MAX_BONUS = 30         # 单日签到积分上限


@router.post("/checkin")
async def checkin(
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db),
):
    """每日签到：发放积分并更新连续签到"""
    user_id = token_data.get("sub", "")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")

    # 检查今天是否已经签到
    if user.last_active_at:
        try:
            last_active_date = user.last_active_at[:10] if len(user.last_active_at) >= 10 else ""
            if last_active_date == today_str:
                # 今日已签到
                return {
                    "success": True,
                    "message": "今日已签到，明天再来吧",
                    "data": {
                        "checked_in": False,
                        "points": user.points,
                        "streak_days": user.streak_days,
                        "level": user.level,
                        "points_awarded": 0,
                    }
                }
        except (ValueError, IndexError):
            pass

    now_str = now.strftime("%Y-%m-%d %H:%M:%S")

    # 计算连续签到逻辑
    # streak_days 在登录时已更新过一次，这里基于 last_active_at 判断是否连续
    if user.last_active_at:
        try:
            last_date = datetime.strptime(user.last_active_at[:10], "%Y-%m-%d").date()
            today = now.date()
            diff = (today - last_date).days
            if diff == 1:
                # 连续签到，streak 已在登录时 +1，但登录不一定发生，这里再确认
                # 如果 streak_days 比实际天数少，说明登录没更新到 -> 加上
                user.streak_days = max(user.streak_days or 1, 1) + 1
            elif diff > 1:
                # 中断，重新开始
                user.streak_days = 1
            elif diff == 0:
                # 同一天（理论上不会到这里，因为上面已拦截）
                user.streak_days = max(user.streak_days or 1, 1)
        except (ValueError, IndexError):
            user.streak_days = 1
    else:
        # 第一次签到
        user.streak_days = 1

    # 计算签到奖励积分
    streak = user.streak_days or 1
    points_earned = CHECKIN_BASE_POINTS + min(streak * CHECKIN_STREAK_BONUS, CHECKIN_MAX_BONUS)
    user.points = (user.points or 0) + points_earned
    user.last_active_at = now_str

    # 根据积分更新等级
    user.level = max(1, (user.points or 0) // 500 + 1)

    # 记录积分流水
    db.add(PointsRecord(
        user_id=user.id,
        amount=points_earned,
        type="earn",
        description=f"连续签到第{streak}天，获得{points_earned}积分",
        created_at=now_str,
    ))

    await db.commit()
    await db.refresh(user)

    return {
        "success": True,
        "message": f"签到成功！连续签到第{streak}天，获得{points_earned}积分",
        "data": {
            "checked_in": True,
            "points": user.points,
            "streak_days": user.streak_days,
            "level": user.level,
            "points_awarded": points_earned,
        }
    }


@router.get("/checkin/status")
async def checkin_status(
    token_data: dict = Depends(_verify_token),
    db: AsyncSession = Depends(get_db),
):
    """获取今日签到状态"""
    user_id = token_data.get("sub", "")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")

    checked_in = False
    if user.last_active_at:
        try:
            last_active_date = user.last_active_at[:10] if len(user.last_active_at) >= 10 else ""
            checked_in = (last_active_date == today_str)
        except (ValueError, IndexError):
            pass

    # 下周签到奖励预估
    streak_now = user.streak_days or 0
    next_points = CHECKIN_BASE_POINTS + min((streak_now + (0 if checked_in else 1)) * CHECKIN_STREAK_BONUS, CHECKIN_MAX_BONUS)

    return {
        "success": True,
        "data": {
            "checked_in": checked_in,
            "streak_days": user.streak_days or 0,
            "points": user.points or 0,
            "level": user.level or 1,
            "next_checkin_points": next_points if not checked_in else 0,
        }
    }


def _serialize_user(user: User) -> dict:
    has_password = bool(user.password_hash)
    return {
        "id": user.id,
        "username": user.username,
        "nickname": user.nickname,
        "avatar": user.avatar,
        "role": user.role,
        "status": user.status,
        "points": user.points,
        "level": user.level,
        "has_password": has_password,
        "ref_code": user.ref_code,
        "invite_count": user.invite_count,
        "streak_days": user.streak_days,
        "phone": user.phone,
        "email": user.email,
        "completed_scenarios": json.loads(user.completed_scenarios) if user.completed_scenarios else [],
        "reported_items": user.reported_items,
        "chat_messages_count": user.chat_messages_count,
        "knowledge_viewed": json.loads(user.knowledge_viewed) if user.knowledge_viewed else [],
        "badges": [],
        "created_at": user.created_at,
        "last_login_at": user.last_login_at,
    }
