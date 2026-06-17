"""积分商城 — 用户端 API"""
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update
from jose import jwt, JWTError
from database import get_db
from models.user import User, PointsRecord
from models.shop import Prize, ExchangeRecord
from schemas import ApiResponse, PrizeInfo, ExchangeRecordInfo, ExchangeRequest
from config import SECRET_KEY, ALGORITHM

router = APIRouter(prefix="/api/shop", tags=["shop"])

now_str = lambda: __import__("datetime").datetime.now(__import__("datetime").timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


async def _verify_user(authorization: str = Header(None), db: AsyncSession = Depends(get_db)) -> User:
    """用户认证，返回 User 对象"""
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
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")
    if user.status == "banned":
        raise HTTPException(status_code=403, detail="账号已被禁用")
    return user


# ==================== 奖品列表 ====================

@router.get("/prizes", response_model=ApiResponse)
async def get_prizes(
    _user: User = Depends(_verify_user),
    category: str = Query(""),
    db: AsyncSession = Depends(get_db),
):
    """获取可兑换奖品列表（仅 active 状态）"""
    query = select(Prize).where(Prize.status == "active")
    if category:
        query = query.where(Prize.category == category)
    query = query.order_by(Prize.sort_order, Prize.points_required)
    result = await db.execute(query)
    prizes = result.scalars().all()

    items = []
    for p in prizes:
        items.append({
            "id": p.id, "name": p.name, "description": p.description,
            "emoji": p.emoji, "image": p.image,
            "points_required": p.points_required,
            "stock": p.stock, "exchanged_count": p.exchanged_count,
            "category": p.category, "status": p.status,
            "sort_order": p.sort_order,
            "created_at": p.created_at, "updated_at": p.updated_at,
        })
    return ApiResponse(data=items)


# ==================== 兑换奖品 ====================

@router.post("/exchange", response_model=ApiResponse)
async def exchange_prize(
    req: ExchangeRequest,
    user: User = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """用户用积分兑换奖品"""
    # 查询奖品
    result = await db.execute(select(Prize).where(Prize.id == req.prize_id))
    prize = result.scalar_one_or_none()
    if not prize:
        raise HTTPException(status_code=404, detail="奖品不存在")
    if prize.status != "active":
        raise HTTPException(status_code=400, detail="该奖品已下架")

    # 检查库存
    if prize.stock > 0 and prize.exchanged_count >= prize.stock:
        raise HTTPException(status_code=400, detail="该奖品库存不足")

    # 检查积分
    if user.points < prize.points_required:
        raise HTTPException(status_code=400, detail=f"积分不足，需要 {prize.points_required} 积分，当前拥有 {user.points} 积分")

    # 扣除积分
    user.points -= prize.points_required
    await db.execute(
        update(User).where(User.id == user.id).values(points=user.points)
    )

    # 记录积分变动
    points_record = PointsRecord(
        user_id=user.id,
        amount=-prize.points_required,
        type="spend",
        description=f"兑换奖品: {prize.name}",
        created_at=now_str(),
    )
    db.add(points_record)

    # 更新库存
    prize.exchanged_count += 1
    prize.updated_at = now_str()

    # 创建兑换记录
    exchange_record = ExchangeRecord(
        user_id=user.id,
        prize_id=prize.id,
        prize_name=prize.name,
        prize_emoji=prize.emoji,
        points_spent=prize.points_required,
        status="completed",
        created_at=now_str(),
        processed_at=now_str(),
    )
    db.add(exchange_record)

    await db.commit()
    await db.refresh(exchange_record)

    return ApiResponse(data={
        "id": exchange_record.id,
        "prize_name": prize.name,
        "points_spent": prize.points_required,
        "remaining_points": user.points,
    }, message=f"成功兑换 {prize.name}！")


# ==================== 兑换记录 ====================

@router.get("/exchange-history", response_model=ApiResponse)
async def get_exchange_history(
    user: User = Depends(_verify_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """获取当前用户的兑换记录"""
    query = select(ExchangeRecord).where(ExchangeRecord.user_id == user.id)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(ExchangeRecord.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    records = result.scalars().all()

    items = [{
        "id": r.id, "user_id": r.user_id,
        "prize_id": r.prize_id, "prize_name": r.prize_name,
        "prize_emoji": r.prize_emoji, "points_spent": r.points_spent,
        "status": r.status, "created_at": r.created_at,
        "processed_at": r.processed_at,
    } for r in records]

    return ApiResponse(data={
        "list": items, "total": total, "page": page, "page_size": page_size,
    })
