"""认证路由"""
import json
import uuid
import random
import string
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from passlib.hash import bcrypt
from jose import jwt, JWTError
from database import get_db
from models.user import User
from schemas import LoginRequest, RegisterRequest, GuestRegisterRequest, SetPasswordRequest, TokenResponse, UserInfo
from config import SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES

router = APIRouter(prefix="/api/auth", tags=["auth"])

ADJECTIVES = ["勇敢", "智慧", "冷静", "阳光", "快乐", "好奇", "温暖", "闪闪", "元气", "敏锐"]
NOUNS = ["熊猫", "小鹿", "海豚", "猫咪", "兔子", "狐狸", "松鼠", "鲸鱼", "飞鸟", "星星"]


def create_token(user_id: str, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": user_id, "role": role, "exp": expire}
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

    # 更新最后登录时间
    user.last_login_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    await db.commit()

    return TokenResponse(
        access_token=create_token(user.id, user.role),
        user=_serialize_user(user),
    )


@router.post("/register", response_model=TokenResponse)
async def register(req: RegisterRequest, db: AsyncSession = Depends(get_db)):
    # 检查用户名是否已存在
    result = await db.execute(select(User).where(User.username == req.username))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="用户名已存在")

    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    user = User(
        username=req.username,
        nickname=req.nickname or req.username,
        password_hash=bcrypt.hash(req.password),
        avatar=f"https://api.dicebear.com/7.x/avataaars/svg?seed={req.username}",
        created_at=now,
        last_login_at=now,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    return TokenResponse(
        access_token=create_token(user.id, user.role),
        user=_serialize_user(user),
    )


@router.post("/guest", response_model=TokenResponse)
async def guest_register(req: GuestRegisterRequest = GuestRegisterRequest(), db: AsyncSession = Depends(get_db)):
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
    user = User(
        username=username,
        nickname=username,
        password_hash="",  # 空密码
        avatar=f"https://api.dicebear.com/7.x/avataaars/svg?seed={username}",
        created_at=now,
        last_login_at=now,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    return TokenResponse(
        access_token=create_token(user.id, user.role),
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
        "completed_scenarios": json.loads(user.completed_scenarios) if user.completed_scenarios else [],
        "reported_items": user.reported_items,
        "chat_messages_count": user.chat_messages_count,
        "knowledge_viewed": json.loads(user.knowledge_viewed) if user.knowledge_viewed else [],
        "badges": [],
        "created_at": user.created_at,
        "last_login_at": user.last_login_at,
    }
