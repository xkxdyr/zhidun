"""管理后台所有 API 路由"""
import asyncio
import csv
import hashlib
import io
import json
import logging
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from math import ceil
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update, delete, desc, case
from jose import jwt, JWTError
from database import get_db
from models.user import User, Badge, UserBadge, PointsRecord
from models.knowledge import FraudType, FraudCase, Scenario, ScenarioStep, ScenarioChoice, RiskRule, KnowledgeArticle
from models.interaction import ChatSession, ChatMessage, RiskDetection, Report, Blacklist
from models.management import OperationLog, SystemSetting, DictItem, Activity
from models.ai import ModelConfig, PromptTemplate, ModelCallLog, SentimentRecord, SelfLearnTask, SelfLearnReview, SelfLearnMaterial
from models.shop import Prize, ExchangeRecord
from schemas import ApiResponse, BadgeDefinitionCreate, BadgeDefinitionUpdate, AwardBadgeRequest, BatchReviewRequest, DictItemCreate, DictItemUpdate
from config import SECRET_KEY, ALGORITHM

router = APIRouter(prefix="/api/admin", tags=["admin"])


# ==================== 认证 & 授权 ====================

async def _require_admin(authorization: str = Header(None), db: AsyncSession = Depends(get_db)) -> User:
    """要求管理员登录，返回 User 对象"""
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

    if user.role not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="无管理员权限")

    return user

now_str = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def paginate(query_result, page: int, page_size: int, total: int) -> dict:
    return {"list": query_result, "total": total, "page": page, "page_size": page_size}


# ==================== Dashboard ====================
def _date_prefix(date_obj):
    """返回日期字符串前缀，如 '2026-06-11'"""
    return date_obj.strftime("%Y-%m-%d")

def _date_prefixes(days: int):
    """生成最近 N 天的日期前缀列表"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return [_date_prefix(today - timedelta(days=i)) for i in range(days)]

def _pct_change(today_val: int, yesterday_val: int) -> int:
    """计算变化百分比，四舍五入"""
    if yesterday_val == 0:
        return 100 if today_val > 0 else 0
    return round((today_val - yesterday_val) / yesterday_val * 100)

async def _count_like(db: AsyncSession, model, col, prefix: str) -> int:
    """按 LIKE 前缀计数，用于字符串日期字段"""
    q = select(func.count()).select_from(model).where(col.like(f"{prefix}%"))
    return (await db.execute(q)).scalar() or 0

@router.get("/dashboard", response_model=ApiResponse)
async def get_dashboard(
    _admin: User = Depends(_require_admin),
    range: str = Query("30", description="时间范围天数: 7/30/90"),
    db: AsyncSession = Depends(get_db)
):
    days = 30
    try:
        days = int(range)
        if days not in (7, 30, 90):
            days = 30
    except (ValueError, TypeError):
        days = 30

    today_str = _date_prefix(datetime.now(timezone.utc))
    yesterday_str = _date_prefix(datetime.now(timezone.utc) - timedelta(days=1))

    # ---- 用户统计 ----
    total_users = (await db.execute(select(func.count()).select_from(User))).scalar()
    today_new_users = await _count_like(db, User, User.created_at, today_str)
    yesterday_new_users = await _count_like(db, User, User.created_at, yesterday_str)
    new_users_change = _pct_change(today_new_users, yesterday_new_users)

    today_active = await _count_like(db, User, User.last_login_at, today_str)
    yesterday_active = await _count_like(db, User, User.last_login_at, yesterday_str)
    active_change = _pct_change(today_active, yesterday_active)

    # ---- 风险检测统计 ----
    risk_blocked = (await db.execute(
        select(func.count()).select_from(RiskDetection)
        .where(RiskDetection.risk_level.in_(["high", "critical"]))
    )).scalar()
    today_risk = await _count_like(db, RiskDetection, RiskDetection.detected_at, today_str)
    yesterday_risk = await _count_like(db, RiskDetection, RiskDetection.detected_at, yesterday_str)
    risk_change = _pct_change(today_risk, yesterday_risk)

    # ---- 举报统计 ----
    report_count = (await db.execute(select(func.count()).select_from(Report))).scalar()
    pending_reports = (await db.execute(
        select(func.count()).select_from(Report).where(Report.status == "pending")
    )).scalar()
    processing_reports = (await db.execute(
        select(func.count()).select_from(Report).where(Report.status == "processing")
    )).scalar()
    resolved_reports = (await db.execute(
        select(func.count()).select_from(Report).where(Report.status == "resolved")
    )).scalar()
    today_reports = await _count_like(db, Report, Report.created_at, today_str)
    yesterday_reports = await _count_like(db, Report, Report.created_at, yesterday_str)
    report_change = _pct_change(today_reports, yesterday_reports)

    # ---- 积分统计 ----
    points_issued = (await db.execute(select(func.sum(User.points)).select_from(User))).scalar() or 0

    # ---- 今日聊天 ----
    today_chats = await _count_like(db, ChatSession, ChatSession.started_at, today_str)
    yesterday_chats = await _count_like(db, ChatSession, ChatSession.started_at, yesterday_str)
    chat_change = _pct_change(today_chats, yesterday_chats)

    # ---- 高/严重风险事件 ----
    high_risk_total = (await db.execute(
        select(func.count()).select_from(RiskDetection)
        .where(RiskDetection.risk_level.in_(["high", "critical"]))
    )).scalar()

    # ---- 趋势数据 (按天汇总) ----
    prefixes = _date_prefixes(days)
    # 反转成从早到晚
    prefixes.reverse()
    trends = []
    for prefix in prefixes:
        new_u = await _count_like(db, User, User.created_at, prefix)
        risk_d = await _count_like(db, RiskDetection, RiskDetection.detected_at, prefix)
        rpt_d = await _count_like(db, Report, Report.created_at, prefix)
        trends.append({
            "date": prefix[-5:],  # MM-DD
            "newUsers": new_u,
            "riskBlocked": risk_d,
            "reports": rpt_d,
        })

    # ---- 欺诈类型分布 ----
    fraud_result = await db.execute(select(FraudType).where(FraudType.status == "active"))
    fraud_distribution = [
        {"name": ft.short_name, "value": ft.case_count or 0, "color": ft.color}
        for ft in fraud_result.scalars()
    ]

    # ---- 风险等级分布 ----
    risk_counts = {"high": 0, "medium": 0, "low": 0, "critical": 0}
    risk_dist_result = await db.execute(
        select(RiskDetection.risk_level, func.count()).group_by(RiskDetection.risk_level)
    )
    for level, count in risk_dist_result:
        risk_counts[level] = count
    risk_distribution = [
        {"name": "高风险", "value": risk_counts.get("high", 0) + risk_counts.get("critical", 0), "color": "#ef4444"},
        {"name": "中风险", "value": risk_counts.get("medium", 0), "color": "#f59e0b"},
        {"name": "低风险", "value": risk_counts.get("low", 0), "color": "#10b981"},
    ]

    # ---- 最近高风险事件 ----
    recent_result = await db.execute(
        select(RiskDetection).where(RiskDetection.risk_level.in_(["high", "critical"]))
        .order_by(RiskDetection.detected_at.desc()).limit(5)
    )
    recent_events = []
    for r in recent_result.scalars():
        uname = ""
        if r.user_id:
            u = (await db.execute(select(User).where(User.id == r.user_id))).scalar_one_or_none()
            if u:
                uname = u.nickname or u.username
        recent_events.append({
            "id": r.id, "user": uname, "type": r.fraud_type_name,
            "risk_level": r.risk_level, "content": (r.content or "")[:50],
            "time": r.detected_at, "status": "已处理",
        })

    # ---- 最近举报 ----
    rpt_result = await db.execute(
        select(Report).order_by(Report.created_at.desc()).limit(5)
    )
    recent_reports = [{"id": r.id, "content": (r.content or "")[:30], "time": r.created_at,
                       "status": r.status, "type": r.type} for r in rpt_result.scalars()]

    return ApiResponse(data={
        "user_count": total_users, "user_count_change": new_users_change,
        "new_users_today": today_new_users, "new_users_today_change": new_users_change,
        "active_today": today_active, "active_today_change": active_change,
        "risk_blocked": risk_blocked, "risk_blocked_change": risk_change,
        "report_count": report_count, "report_count_change": report_change,
        "pending_report_count": pending_reports,
        "points_issued": points_issued, "points_issued_change": 0,
        "chat_sessions_today": today_chats, "chat_sessions_today_change": chat_change,
        "high_risk_events": high_risk_total, "high_risk_events_change": 0,
        "trends": trends,
        "fraud_type_distribution": fraud_distribution,
        "risk_level_distribution": risk_distribution,
        "recent_events": recent_events,
        "report_stats": {"pending": pending_reports, "processing": processing_reports, "resolved": resolved_reports},
        "recent_reports": recent_reports,
    })


# ==================== Dashboard Export ====================
@router.get("/dashboard/export", response_model=None)
async def export_dashboard(
    _admin: User = Depends(_require_admin),
    range: str = Query("30", description="时间范围天数: 7/30/90"),
    db: AsyncSession = Depends(get_db)
):
    """导出仪表盘统计数据为 CSV 文件"""
    # 复用 Dashboard 的数据计算逻辑
    days = 30
    try:
        days = int(range)
        if days not in (7, 30, 90):
            days = 30
    except (ValueError, TypeError):
        days = 30

    today_str = _date_prefix(datetime.now(timezone.utc))
    yesterday_str = _date_prefix(datetime.now(timezone.utc) - timedelta(days=1))

    # ---- 用户统计 ----
    total_users = (await db.execute(select(func.count()).select_from(User))).scalar()
    today_new_users = await _count_like(db, User, User.created_at, today_str)
    today_active = await _count_like(db, User, User.last_login_at, today_str)

    # ---- 风险检测统计 ----
    risk_blocked = (await db.execute(
        select(func.count()).select_from(RiskDetection)
        .where(RiskDetection.risk_level.in_(["high", "critical"]))
    )).scalar()

    # ---- 举报统计 ----
    report_count = (await db.execute(select(func.count()).select_from(Report))).scalar()
    pending_reports = (await db.execute(
        select(func.count()).select_from(Report).where(Report.status == "pending")
    )).scalar()
    processing_reports = (await db.execute(
        select(func.count()).select_from(Report).where(Report.status == "processing")
    )).scalar()
    resolved_reports = (await db.execute(
        select(func.count()).select_from(Report).where(Report.status == "resolved")
    )).scalar()

    # ---- 积分统计 ----
    points_issued = (await db.execute(select(func.sum(User.points)).select_from(User))).scalar() or 0

    # ---- 今日聊天 ----
    today_chats = await _count_like(db, ChatSession, ChatSession.started_at, today_str)

    # ---- 高/严重风险事件 ----
    high_risk_total = (await db.execute(
        select(func.count()).select_from(RiskDetection)
        .where(RiskDetection.risk_level.in_(["high", "critical"]))
    )).scalar()

    # ---- 趋势 ----
    prefixes = _date_prefixes(days)
    prefixes.reverse()
    trends = []
    for prefix in prefixes:
        new_u = await _count_like(db, User, User.created_at, prefix)
        risk_d = await _count_like(db, RiskDetection, RiskDetection.detected_at, prefix)
        rpt_d = await _count_like(db, Report, Report.created_at, prefix)
        trends.append({"date": prefix[-5:], "newUsers": new_u, "riskBlocked": risk_d, "reports": rpt_d})

    # ---- 欺诈类型分布 ----
    fraud_result = await db.execute(select(FraudType).where(FraudType.status == "active"))
    fraud_distribution = [
        {"name": ft.short_name, "value": ft.case_count or 0}
        for ft in fraud_result.scalars()
    ]

    # ---- 风险等级分布 ----
    risk_counts = {"high": 0, "medium": 0, "low": 0, "critical": 0}
    risk_dist_result = await db.execute(
        select(RiskDetection.risk_level, func.count()).group_by(RiskDetection.risk_level)
    )
    for level, count in risk_dist_result:
        risk_counts[level] = count

    # ---- 生成 CSV ----
    output = io.StringIO()
    output.write("\ufeff")  # BOM for Excel 中文兼容
    writer = csv.writer(output)

    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    range_label = f"近{days}天"

    # 区块一：汇总统计
    writer.writerow(["===== 仪表盘统计报表 ====="])
    writer.writerow(["导出时间", now_str])
    writer.writerow(["统计范围", range_label])
    writer.writerow([])
    writer.writerow(["=== 核心指标汇总 ==="])
    writer.writerow(["指标", "数值"])
    writer.writerow(["用户总数", total_users])
    writer.writerow(["今日新增用户", today_new_users])
    writer.writerow(["今日活跃用户", today_active])
    writer.writerow(["风险劝阻总数(高/极高)", risk_blocked])
    writer.writerow(["高风险事件数", high_risk_total])
    writer.writerow(["举报总数", report_count])
    writer.writerow(["待处理举报", pending_reports])
    writer.writerow(["处理中举报", processing_reports])
    writer.writerow(["已处理举报", resolved_reports])
    writer.writerow(["累计发放积分", points_issued])
    writer.writerow(["今日会话数", today_chats])
    writer.writerow([])

    # 区块二：每日趋势
    writer.writerow(["=== 每日趋势数据 ==="])
    writer.writerow(["日期", "新增用户", "风险劝阻", "举报数量"])
    for t in trends:
        writer.writerow([t["date"], t["newUsers"], t["riskBlocked"], t["reports"]])
    writer.writerow([])

    # 区块三：欺诈类型分布
    writer.writerow(["=== 欺诈类型分布 ==="])
    writer.writerow(["类型名称", "案例数量"])
    fraud_total = sum(f["value"] for f in fraud_distribution)
    for f in fraud_distribution:
        pct = f"{(f['value'] / fraud_total * 100):.1f}%" if fraud_total > 0 else "0%"
        writer.writerow([f["name"], f"{f['value']} ({pct})"])
    writer.writerow([])

    # 区块四：风险等级分布
    writer.writerow(["=== 风险等级分布 ==="])
    writer.writerow(["风险等级", "数量"])
    writer.writerow(["高风险/极高", risk_counts.get("high", 0) + risk_counts.get("critical", 0)])
    writer.writerow(["中风险", risk_counts.get("medium", 0)])
    writer.writerow(["低风险", risk_counts.get("low", 0)])

    output.seek(0)
    now_ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8-sig",
        headers={
            "Content-Disposition": f"attachment; filename=dashboard_export_{now_ts}.csv"
        },
    )


# ==================== Users ====================
@router.get("/users", response_model=ApiResponse)
async def get_users(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), status: str = Query(""), role: str = Query(""),
    is_guest: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(User)
    if keyword:
        query = query.where(User.username.contains(keyword) | User.nickname.contains(keyword))
    if status:
        query = query.where(User.status == status)
    if role:
        query = query.where(User.role == role)
    if is_guest == "true":
        query = query.where((User.password_hash == None) | (User.password_hash == ""))
    elif is_guest == "false":
        query = query.where(User.password_hash != "", User.password_hash != None)

    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(query.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size))

    users = [{"id": u.id, "username": u.username, "nickname": u.nickname, "avatar": u.avatar,
              "role": u.role, "status": u.status, "points": u.points, "level": u.level,
              "created_at": u.created_at, "last_login_at": u.last_login_at,
              "phone": u.phone, "email": u.email,
              "has_password": bool(u.password_hash)}
             for u in result.scalars()]

    return ApiResponse(data=paginate(users, page, page_size, total))


@router.put("/users/{user_id}/status", response_model=ApiResponse)
async def update_user_status(user_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    status_val = req.get("status", "")
    if status_val not in ("active", "inactive", "banned"):
        raise HTTPException(status_code=400, detail="无效的状态值")
    await db.execute(update(User).where(User.id == user_id).values(status=status_val))
    await db.commit()
    return ApiResponse(message="更新成功")


@router.put("/users/{user_id}", response_model=ApiResponse)
async def update_user(user_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """管理员编辑用户信息：昵称、角色、手机号、邮箱"""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    allowed = {"nickname", "role", "phone", "email"}
    values = {k: v for k, v in req.items() if k in allowed and v is not None}
    if "role" in values and values["role"] not in ("super_admin", "admin", "user"):
        raise HTTPException(status_code=400, detail="无效的角色值")
    if values:
        await db.execute(update(User).where(User.id == user_id).values(**values))
        await db.commit()
    # 返回更新后的用户信息
    await db.refresh(user)
    return ApiResponse(data={"id": user.id, "username": user.username, "nickname": user.nickname,
                             "avatar": user.avatar, "role": user.role, "status": user.status,
                             "phone": user.phone, "email": user.email},
                       message="更新成功")


# ==================== Fraud Types (Admin CRUD) ====================
@router.get("/fraud-types", response_model=ApiResponse)
async def admin_get_fraud_types(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), risk_level: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(FraudType)
    if keyword:
        query = query.where(FraudType.name.contains(keyword) | FraudType.short_name.contains(keyword))
    if risk_level:
        query = query.where(FraudType.risk_level == risk_level)

    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(query.order_by(FraudType.created_at.desc()).offset((page - 1) * page_size).limit(page_size))

    items = [{"id": ft.id, "name": ft.name, "short_name": ft.short_name, "emoji": ft.emoji,
              "color": ft.color, "risk_level": ft.risk_level, "description": ft.description,
              "case_count": ft.case_count, "view_count": ft.view_count, "status": ft.status,
              "created_at": ft.created_at, "updated_at": ft.updated_at,
              "characteristics": json.loads(ft.characteristics) if ft.characteristics else [],
              "typical_script": json.loads(ft.typical_script) if ft.typical_script else [],
              "red_flags": json.loads(ft.red_flags) if ft.red_flags else [],
              "prevention": json.loads(ft.prevention) if ft.prevention else [],
              "legal_reference": ft.legal_reference, "hotline": ft.hotline,
              "keywords": json.loads(ft.keywords) if ft.keywords else [],
              }
             for ft in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.post("/fraud-types", response_model=ApiResponse)
async def create_fraud_type(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """创建诈骗类型知识条目"""
    import uuid
    ft = FraudType(
        id=req.get("id") or uuid.uuid4().hex[:12],
        name=req.get("name", ""),
        short_name=req.get("short_name", ""),
        emoji=req.get("emoji", "📋"),
        color=req.get("color", "#4F6EF7"),
        risk_level=req.get("risk_level", "medium"),
        description=req.get("description", ""),
        legal_reference=req.get("legal_reference", ""),
        hotline=req.get("hotline", "96110"),
        status=req.get("status", "active"),
        characteristics=json.dumps(req.get("characteristics", []), ensure_ascii=False),
        typical_script=json.dumps(req.get("typical_script", []), ensure_ascii=False),
        red_flags=json.dumps(req.get("red_flags", []), ensure_ascii=False),
        prevention=json.dumps(req.get("prevention", []), ensure_ascii=False),
        keywords=json.dumps(req.get("keywords", []), ensure_ascii=False),
        case_count=req.get("case_count", 0),
        view_count=0,
        created_at=now_str(),
        updated_at=now_str(),
    )
    db.add(ft)
    await db.commit()
    return ApiResponse(data={"id": ft.id}, message="创建成功")


@router.put("/fraud-types/{fraud_id}", response_model=ApiResponse)
async def update_fraud_type(fraud_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(FraudType).where(FraudType.id == fraud_id))
    ft = result.scalar_one_or_none()
    if not ft:
        raise HTTPException(status_code=404, detail="未找到")

    for field in ["name", "short_name", "emoji", "color", "risk_level", "description",
                  "legal_reference", "hotline", "status"]:
        if field in req:
            setattr(ft, field, req[field])
    for field in ["characteristics", "typical_script", "red_flags", "prevention", "keywords"]:
        if field in req:
            setattr(ft, field, json.dumps(req[field], ensure_ascii=False))
    ft.updated_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


# ==================== Fraud Cases (真实案例) ====================

@router.get("/fraud-cases", response_model=ApiResponse)
async def list_fraud_cases(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), fraud_type_id: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    """获取真实诈骗案例列表"""
    query = select(FraudCase)
    if keyword:
        query = query.where(FraudCase.title.contains(keyword) | FraudCase.summary.contains(keyword))
    if fraud_type_id:
        query = query.where(FraudCase.fraud_type_id == fraud_type_id)

    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(query.order_by(FraudCase.created_at.desc()).offset((page - 1) * page_size).limit(page_size))

    items = [{"id": c.id, "fraud_type_id": c.fraud_type_id, "title": c.title,
              "summary": c.summary, "loss": c.loss, "created_at": c.created_at}
             for c in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.post("/fraud-cases", response_model=ApiResponse)
async def create_fraud_case(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """创建诈骗案例"""
    import uuid
    fc = FraudCase(
        id=req.get("id") or uuid.uuid4().hex[:12],
        fraud_type_id=req.get("fraud_type_id", ""),
        title=req.get("title", ""),
        summary=req.get("summary", ""),
        loss=req.get("loss", ""),
        created_at=now_str(),
    )
    db.add(fc)
    await db.commit()
    return ApiResponse(data={"id": fc.id}, message="创建成功")


@router.put("/fraud-cases/{case_id}", response_model=ApiResponse)
async def update_fraud_case(case_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """更新诈骗案例"""
    result = await db.execute(select(FraudCase).where(FraudCase.id == case_id))
    fc = result.scalar_one_or_none()
    if not fc:
        raise HTTPException(status_code=404, detail="案例不存在")
    for field in ["fraud_type_id", "title", "summary", "loss"]:
        if field in req:
            setattr(fc, field, req[field])
    await db.commit()
    return ApiResponse(message="更新成功")


@router.delete("/fraud-cases/{case_id}", response_model=ApiResponse)
async def delete_fraud_case(case_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """删除诈骗案例"""
    result = await db.execute(select(FraudCase).where(FraudCase.id == case_id))
    fc = result.scalar_one_or_none()
    if not fc:
        raise HTTPException(status_code=404, detail="案例不存在")
    await db.delete(fc)
    await db.commit()
    return ApiResponse(message="删除成功")


# ==================== Scenarios (Admin) ====================
@router.get("/scenarios", response_model=ApiResponse)
async def admin_get_scenarios(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    db: AsyncSession = Depends(get_db)
):
    total = (await db.execute(select(func.count()).select_from(Scenario))).scalar()
    result = await db.execute(
        select(Scenario).order_by(Scenario.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = []
    for s in result.scalars():
        # 获取诈骗类型名
        ft_result = await db.execute(select(FraudType.name).where(FraudType.id == s.fraud_type_id))
        ft_name = ft_result.scalar() or ""
        # 获取步骤数
        step_count = (await db.execute(
            select(func.count()).select_from(ScenarioStep).where(ScenarioStep.scenario_id == s.id)
        )).scalar() or 0
        items.append({"id": s.id, "title": s.title, "fraud_type_id": s.fraud_type_id,
                      "fraud_type_name": ft_name, "emoji": s.emoji,
                      "difficulty": s.difficulty, "description": s.description, "total_points": s.total_points,
                      "estimated_minutes": s.estimated_minutes, "step_count": step_count,
                      "play_count": s.play_count, "complete_count": s.complete_count,
                      "avg_score": s.avg_score, "status": s.status,
                      "completion_message": s.completion_message,
                      "created_at": s.created_at, "updated_at": s.updated_at})
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Risk Rules ====================
@router.get("/risk-rules", response_model=ApiResponse)
async def admin_get_risk_rules(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), level: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(RiskRule)
    if keyword:
        query = query.where(RiskRule.name.contains(keyword) | RiskRule.pattern.contains(keyword))
    if level:
        query = query.where(RiskRule.level == level)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(query.order_by(RiskRule.hit_count.desc()).offset((page - 1) * page_size).limit(page_size))
    items = [{"id": r.id, "name": r.name, "pattern": r.pattern, "level": r.level,
              "fraud_type": r.fraud_type, "intent_type": r.intent_type, "message": r.message,
              "status": r.status, "hit_count": r.hit_count, "precision": r.precision,
              "created_at": r.created_at}
             for r in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Risk Detections ====================
@router.get("/risk-detections", response_model=ApiResponse)
async def get_risk_detections(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), risk_level: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(RiskDetection)
    if keyword:
        query = query.where(RiskDetection.content.contains(keyword))
    if risk_level:
        query = query.where(RiskDetection.risk_level == risk_level)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(RiskDetection.detected_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": r.id, "user_id": r.user_id, "content": r.content, "risk_level": r.risk_level,
              "fraud_type_id": r.fraud_type_id, "fraud_type_name": r.fraud_type_name,
              "action": r.action, "detail": r.detail, "status": r.status, "detected_at": r.detected_at}
             for r in result.scalars()]
    # 补充用户名
    for item in items:
        user = (await db.execute(select(User).where(User.id == item["user_id"]))).scalar_one_or_none()
        item["username"] = user.nickname or user.username if user else "未知"
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Reports ====================
@router.get("/reports", response_model=ApiResponse)
async def get_reports(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), status: str = Query(""), type: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(Report)
    if keyword:
        query = query.where(Report.content.contains(keyword))
    if status:
        query = query.where(Report.status == status)
    if type:
        query = query.where(Report.type == type)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(Report.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": r.id, "user_id": r.user_id, "type": r.type, "content": r.content,
              "url": r.url, "contact": r.contact, "status": r.status, "result": r.result or "",
              "handler_name": r.handler_name, "created_at": r.created_at, "processed_at": r.processed_at or ""}
             for r in result.scalars()]
    for item in items:
        user = (await db.execute(select(User).where(User.id == item["user_id"]))).scalar_one_or_none()
        item["username"] = user.nickname or user.username if user else "未知"
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.put("/reports/{report_id}", response_model=ApiResponse)
async def update_report(report_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    r = (await db.execute(select(Report).where(Report.id == report_id))).scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    if "status" in req:
        r.status = req["status"]
    if "result" in req:
        r.result = req["result"]
    if "handler_name" in req:
        r.handler_name = req["handler_name"]
    r.processed_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


# ==================== Blacklist ====================
@router.get("/blacklists", response_model=ApiResponse)
async def get_blacklists(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), type: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(Blacklist)
    if keyword:
        query = query.where(Blacklist.value.contains(keyword) | Blacklist.reason.contains(keyword))
    if type:
        query = query.where(Blacklist.type == type)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(Blacklist.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": b.id, "type": b.type, "value": b.value, "reason": b.reason,
              "source": b.source, "status": b.status, "hit_count": b.hit_count,
              "last_hit_at": b.last_hit_at or "", "created_at": b.created_at}
             for b in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.post("/blacklists", response_model=ApiResponse)
async def add_blacklist(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    bl = Blacklist(
        type=req["type"], value=req["value"], reason=req.get("reason", ""),
        source=req.get("source", "manual"), created_at=now_str(),
    )
    db.add(bl)
    await db.commit()
    await db.refresh(bl)
    return ApiResponse(data={"id": bl.id}, message="添加成功")


@router.put("/blacklists/{bl_id}", response_model=ApiResponse)
async def update_blacklist(bl_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Blacklist).where(Blacklist.id == bl_id))
    bl = result.scalar_one_or_none()
    if not bl:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["type", "value", "reason", "source", "status"]:
        if field in req:
            setattr(bl, field, req[field])
    await db.commit()
    return ApiResponse(message="更新成功")


@router.delete("/blacklists/{bl_id}", response_model=ApiResponse)
async def delete_blacklist(bl_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(Blacklist).where(Blacklist.id == bl_id))
    await db.commit()
    return ApiResponse(message="已删除")


# ==================== Chat Sessions ====================
@router.get("/chat-sessions", response_model=ApiResponse)
async def get_chat_sessions_admin(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), risk_level: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(ChatSession)
    if keyword:
        query = query.where(ChatSession.last_message.contains(keyword))
    if risk_level:
        query = query.where(ChatSession.risk_level == risk_level)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(ChatSession.started_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = []
    for s in result.scalars():
        user = (await db.execute(select(User).where(User.id == s.user_id))).scalar_one_or_none()
        # 查询该会话的消息类型（去重）
        msg_types_raw = (await db.execute(
            select(ChatMessage.type).where(ChatMessage.session_id == s.id).distinct()
        )).scalars().all()
        msg_types = list(dict.fromkeys(msg_types_raw))  # 去重保持顺序
        # 用户名：优先昵称再用户名，用户不存在则显示 ID 前8位
        if user:
            display_name = user.nickname or user.username or f"用户{s.user_id[:8]}"
            avatar_url = user.avatar or ""
        else:
            display_name = f"用户{s.user_id[:8]}"
            avatar_url = ""
        items.append({
            "id": s.id, "user_id": s.user_id,
            "username": display_name,
            "avatar": avatar_url,
            "started_at": s.started_at, "ended_at": s.ended_at or "",
            "risk_level": s.risk_level, "message_count": s.message_count,
            "last_message": s.last_message, "status": s.status,
            "msg_types": msg_types,
        })
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Chat Session Stats ====================
@router.get("/chat-sessions-stats", response_model=ApiResponse)
async def get_chat_session_stats(
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """返回会话统计数据：总会话/今日会话/高风险/劝阻成功"""
    today_prefix = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    total = (await db.execute(select(func.count()).select_from(ChatSession))).scalar() or 0
    today = (await db.execute(
        select(func.count()).select_from(ChatSession)
        .where(ChatSession.started_at.like(f"{today_prefix}%"))
    )).scalar() or 0
    high_risk_today = (await db.execute(
        select(func.count()).select_from(ChatSession).where(
            ChatSession.started_at.like(f"{today_prefix}%"),
            ChatSession.risk_level.in_(["high", "critical"]),
        )
    )).scalar() or 0
    deterred = (await db.execute(
        select(func.count()).select_from(ChatSession).where(
            ChatSession.status == "ended",
            ChatSession.risk_level != "none",
        )
    )).scalar() or 0

    return ApiResponse(data={
        "total_sessions": total,
        "today_sessions": today,
        "high_risk_today": high_risk_today,
        "deterred": deterred,
    })


# ==================== Chat Session Detail Messages ====================
@router.get("/chat-sessions/{session_id}/messages", response_model=ApiResponse)
async def get_chat_session_messages_admin(
    session_id: str,
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """管理员查看会话消息详情"""
    msg_result = await db.execute(
        select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.created_at)
    )
    messages = [{
        "id": m.id, "role": m.role, "type": m.type, "text": m.text,
        "risk_level": m.risk_level, "detected_fraud_type": m.detected_fraud_type,
        "image_url": m.image_url, "voice_url": m.voice_url,
        "voice_duration": m.voice_duration, "created_at": m.created_at,
    } for m in msg_result.scalars()]
    return ApiResponse(data={"messages": messages})


# ==================== Chat Session Export ====================
@router.get("/chat-sessions/export", response_model=None)
async def export_chat_sessions_admin(
    _admin: User = Depends(_require_admin),
    keyword: str = Query(""), risk_level: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    """导出所有会话数据为 CSV 文件（支持筛选）"""
    query = select(ChatSession)
    if keyword:
        query = query.where(ChatSession.last_message.contains(keyword))
    if risk_level:
        query = query.where(ChatSession.risk_level == risk_level)
    result = await db.execute(query.order_by(ChatSession.started_at.desc()))
    sessions = result.scalars().all()

    output = io.StringIO()
    output.write("\ufeff")  # BOM for Excel 中文兼容
    writer = csv.writer(output)

    # 表头
    headers = ["会话ID", "用户ID", "用户名", "风险等级", "消息数",
               "最新消息", "消息类型", "开始时间", "结束时间", "状态"]
    writer.writerow(headers)

    risk_label = {"none": "无风险", "low": "低", "medium": "中", "high": "高", "critical": "极高"}
    status_label = {"active": "进行中", "ended": "已结束"}

    for s in sessions:
        user = (await db.execute(select(User).where(User.id == s.user_id))).scalar_one_or_none()
        display_name = user.nickname or user.username if user else f"用户{s.user_id[:8]}"

        # 查询消息类型
        msg_types_raw = (await db.execute(
            select(ChatMessage.type).where(ChatMessage.session_id == s.id).distinct()
        )).scalars().all()
        type_map = {"text": "文字", "image": "图片", "voice": "语音"}
        msg_types_str = "、".join(type_map.get(t, t) for t in msg_types_raw) if msg_types_raw else "文字"

        writer.writerow([
            s.id,
            s.user_id,
            display_name,
            risk_label.get(s.risk_level, s.risk_level),
            s.message_count,
            s.last_message,
            msg_types_str,
            s.started_at,
            s.ended_at or "",
            status_label.get(s.status, s.status),
        ])

    output.seek(0)
    now = datetime.now().strftime("%Y%m%d_%H%M%S")
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8-sig",
        headers={
            "Content-Disposition": f"attachment; filename=chat_sessions_export_{now}.csv"
        },
    )


# ==================== Points Records ====================
@router.get("/points", response_model=ApiResponse)
async def get_points_records_admin(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), type: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(PointsRecord)
    if type:
        query = query.where(PointsRecord.type == type)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(PointsRecord.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = []
    for r in result.scalars():
        user = (await db.execute(select(User).where(User.id == r.user_id))).scalar_one_or_none()
        items.append({"id": r.id, "user_id": r.user_id, "amount": r.amount, "type": r.type,
                      "description": r.description, "created_at": r.created_at,
                      "username": user.nickname or user.username if user else ""})
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Badges ====================
@router.get("/badges", response_model=ApiResponse)
async def get_badge_records_admin(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    db: AsyncSession = Depends(get_db)
):
    total = (await db.execute(select(func.count()).select_from(UserBadge))).scalar()
    result = await db.execute(
        select(UserBadge, Badge).join(Badge, UserBadge.badge_id == Badge.id)
        .order_by(UserBadge.unlocked_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = []
    for ub, b in result:
        user = (await db.execute(select(User).where(User.id == ub.user_id))).scalar_one_or_none()
        items.append({"id": ub.id, "user_id": ub.user_id, "badge_id": b.id,
                      "badge_name": b.name, "badge_emoji": b.emoji,
                      "username": user.nickname or user.username if user else "",
                      "unlocked_at": ub.unlocked_at})
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Badge Definitions CRUD ====================
@router.get("/badge-definitions", response_model=ApiResponse)
async def get_badge_definitions(
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """获取所有勋章定义列表"""
    result = await db.execute(select(Badge).order_by(Badge.sort_order))
    badges = [{"id": b.id, "name": b.name, "description": b.description,
               "emoji": b.emoji, "condition_type": b.condition_type,
               "condition_value": b.condition_value, "sort_order": b.sort_order}
              for b in result.scalars()]
    return ApiResponse(data=badges)


@router.post("/badges", response_model=ApiResponse)
async def create_badge_definition(
    data: BadgeDefinitionCreate,
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """新增勋章定义"""
    existing = (await db.execute(select(Badge).where(Badge.id == data.id))).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail=f"勋章ID '{data.id}' 已存在")
    badge = Badge(
        id=data.id, name=data.name, emoji=data.emoji,
        description=data.description, condition_type=data.condition_type,
        condition_value=data.condition_value, sort_order=data.sort_order,
    )
    db.add(badge)
    await db.commit()
    return ApiResponse(message="勋章创建成功", data={
        "id": badge.id, "name": badge.name, "emoji": badge.emoji,
        "description": badge.description, "condition_type": badge.condition_type,
        "condition_value": badge.condition_value, "sort_order": badge.sort_order,
    })


@router.put("/badges/{badge_id}", response_model=ApiResponse)
async def update_badge_definition(
    badge_id: str,
    data: BadgeDefinitionUpdate,
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """编辑勋章定义"""
    badge = (await db.execute(select(Badge).where(Badge.id == badge_id))).scalar_one_or_none()
    if not badge:
        raise HTTPException(status_code=404, detail="勋章不存在")
    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(badge, key, value)
    await db.commit()
    await db.refresh(badge)
    return ApiResponse(message="勋章更新成功", data={
        "id": badge.id, "name": badge.name, "emoji": badge.emoji,
        "description": badge.description, "condition_type": badge.condition_type,
        "condition_value": badge.condition_value, "sort_order": badge.sort_order,
    })


@router.delete("/badges/{badge_id}", response_model=ApiResponse)
async def delete_badge_definition(
    badge_id: str,
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """删除勋章定义（同时删除用户已获得的记录）"""
    badge = (await db.execute(select(Badge).where(Badge.id == badge_id))).scalar_one_or_none()
    if not badge:
        raise HTTPException(status_code=404, detail="勋章不存在")
    # 删除关联的用户勋章记录
    await db.execute(delete(UserBadge).where(UserBadge.badge_id == badge_id))
    await db.delete(badge)
    await db.commit()
    return ApiResponse(message="勋章已删除")


@router.post("/badges/award", response_model=ApiResponse)
async def award_badge_to_user(
    data: AwardBadgeRequest,
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """手动授予勋章给指定用户"""
    # 检查用户是否存在
    user = (await db.execute(select(User).where(User.id == data.user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    # 检查勋章是否存在
    badge = (await db.execute(select(Badge).where(Badge.id == data.badge_id))).scalar_one_or_none()
    if not badge:
        raise HTTPException(status_code=404, detail="勋章不存在")
    # 检查是否已拥有
    existing = (await db.execute(
        select(UserBadge).where(UserBadge.user_id == data.user_id, UserBadge.badge_id == data.badge_id)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="该用户已拥有此勋章")
    # 授予勋章
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    user_badge = UserBadge(user_id=data.user_id, badge_id=data.badge_id, unlocked_at=now_str)
    db.add(user_badge)
    await db.commit()
    return ApiResponse(message="勋章授予成功", data={
        "user_id": data.user_id, "badge_id": data.badge_id,
        "badge_name": badge.name, "badge_emoji": badge.emoji, "unlocked_at": now_str,
    })


# ==================== Operation Logs ====================
@router.get("/logs", response_model=ApiResponse)
async def get_logs(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""),
    action: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(OperationLog)
    if keyword:
        query = query.where(OperationLog.action.contains(keyword) | OperationLog.target.contains(keyword) | OperationLog.operator_name.contains(keyword) | OperationLog.detail.contains(keyword))
    if action:
        query = query.where(OperationLog.action == action)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(OperationLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": l.id, "operator_id": l.operator_id, "operator_name": l.operator_name,
              "action": l.action, "target": l.target, "detail": l.detail,
              "ip": l.ip, "created_at": l.created_at} for l in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.get("/logs/export", response_model=None)
async def export_logs(
    _admin: User = Depends(_require_admin),
    keyword: str = Query(""),
    action: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    """导出操作日志为 CSV 文件（支持筛选）"""
    query = select(OperationLog)
    if keyword:
        query = query.where(OperationLog.action.contains(keyword) | OperationLog.target.contains(keyword) | OperationLog.operator_name.contains(keyword) | OperationLog.detail.contains(keyword))
    if action:
        query = query.where(OperationLog.action == action)
    result = await db.execute(query.order_by(OperationLog.created_at.desc()))
    logs = result.scalars().all()

    output = io.StringIO()
    output.write("\ufeff")  # BOM for Excel 中文兼容
    writer = csv.writer(output)

    # 表头
    headers = ["操作人", "操作类型", "操作对象", "详情", "IP地址", "时间"]
    writer.writerow(headers)

    for l in logs:
        writer.writerow([
            l.operator_name or "",
            l.action or "",
            l.target or "",
            l.detail or "",
            l.ip or "",
            l.created_at or "",
        ])

    output.seek(0)
    now = datetime.now().strftime("%Y%m%d_%H%M%S")
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8-sig",
        headers={
            "Content-Disposition": f"attachment; filename=operation_logs_export_{now}.csv"
        },
    )


@router.get("/logs/actions", response_model=ApiResponse)
async def get_log_actions(
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """返回所有出现过的操作类型（去重）"""
    result = await db.execute(
        select(OperationLog.action).distinct().order_by(OperationLog.action)
    )
    actions = [row[0] for row in result.all() if row[0]]
    return ApiResponse(data=actions)


# ==================== System Settings ====================
@router.get("/settings", response_model=ApiResponse)
async def get_settings(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SystemSetting))
    settings = [{"key": s.key, "value": s.value, "description": s.description,
                 "category": s.category, "updated_at": s.updated_at} for s in result.scalars()]
    return ApiResponse(data=settings)


@router.put("/settings/{key}", response_model=ApiResponse)
async def update_setting(key: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SystemSetting).where(SystemSetting.key == key))
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="未找到设置项")
    s.value = req.get("value", s.value)
    s.updated_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


# ==================== Dict ====================
@router.get("/dict", response_model=ApiResponse)
async def get_dict(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(DictItem).order_by(DictItem.category, DictItem.sort_order))
    items = [{"id": d.id, "category": d.category, "label": d.label, "value": d.value,
              "description": d.description, "color": d.color, "sort_order": d.sort_order}
             for d in result.scalars()]
    return ApiResponse(data=items)


@router.post("/dict", response_model=ApiResponse)
async def create_dict(req: DictItemCreate, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """新增字典项"""
    import uuid
    item = DictItem(
        id=uuid.uuid4().hex[:12],
        category=req.category,
        label=req.label,
        value=req.value,
        description=req.description or "",
        color=req.color or "",
        sort_order=req.sort_order or 0,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return ApiResponse(data={
        "id": item.id, "category": item.category, "label": item.label,
        "value": item.value, "description": item.description,
        "color": item.color, "sort_order": item.sort_order,
    }, message="字典项添加成功")


@router.put("/dict/{dict_id}", response_model=ApiResponse)
async def update_dict(dict_id: str, req: DictItemUpdate, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """编辑字典项"""
    result = await db.execute(select(DictItem).where(DictItem.id == dict_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="字典项不存在")
    update_data = req.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        setattr(item, field, val)
    await db.commit()
    await db.refresh(item)
    return ApiResponse(data={
        "id": item.id, "category": item.category, "label": item.label,
        "value": item.value, "description": item.description,
        "color": item.color, "sort_order": item.sort_order,
    }, message="字典项修改成功")


@router.delete("/dict/{dict_id}", response_model=ApiResponse)
async def delete_dict(dict_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """删除字典项"""
    result = await db.execute(select(DictItem).where(DictItem.id == dict_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="字典项不存在")
    await db.delete(item)
    await db.commit()
    return ApiResponse(message="字典项已删除")


# ==================== Model Config ====================
@router.get("/model-configs", response_model=ApiResponse)
async def get_model_configs(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ModelConfig))
    items = [{"id": m.id, "name": m.name, "provider": m.provider, "model_name": m.model_name,
              "api_endpoint": m.api_endpoint, "api_key": m.api_key,
              "temperature": m.temperature, "max_tokens": m.max_tokens, "top_p": m.top_p,
              "status": m.status, "is_default": bool(m.is_default),
              "supports_vision": bool(m.supports_vision),
              "supports_audio": bool(m.supports_audio),
              "applicable_scenarios": json.loads(m.applicable_scenarios) if m.applicable_scenarios else [],
              "enabled_features": json.loads(m.enabled_features) if m.enabled_features else [],
              "weight": m.weight, "auto_adjust": bool(m.auto_adjust),
              "created_at": m.created_at, "updated_at": m.updated_at,
              "last_test_at": m.last_test_at or "", "response_time": m.response_time}
             for m in result.scalars()]
    return ApiResponse(data=items)


@router.post("/model-configs", response_model=ApiResponse)
async def create_model_config(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """创建模型配置"""
    import uuid as _uuid
    config_id = _uuid.uuid4().hex[:12]
    m = ModelConfig(
        id=config_id,
        name=req.get("name", ""),
        provider=req.get("provider", "openai"),
        model_name=req.get("model_name", ""),
        api_endpoint=req.get("api_endpoint", ""),
        api_key=req.get("api_key", ""),
        temperature=req.get("temperature", 0.7),
        max_tokens=req.get("max_tokens", 4096),
        top_p=req.get("top_p", 0.9),
        status="disconnected",
        is_default=1 if req.get("is_default") else 0,
        supports_vision=1 if req.get("supports_vision") else 0,
        supports_audio=1 if req.get("supports_audio") else 0,
        applicable_scenarios=json.dumps(req.get("applicable_scenarios", []), ensure_ascii=False),
        enabled_features=json.dumps(req.get("enabled_features", []), ensure_ascii=False),
        weight=req.get("weight", 100),
        auto_adjust=1 if req.get("auto_adjust") else 0,
        created_at=now_str(),
        updated_at=now_str(),
    )
    db.add(m)
    await db.commit()
    return ApiResponse(data={"id": config_id}, message="创建成功")


@router.put("/model-configs/{config_id}", response_model=ApiResponse)
async def update_model_config(config_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ModelConfig).where(ModelConfig.id == config_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["name", "provider", "model_name", "api_endpoint", "api_key",
                  "temperature", "max_tokens", "top_p", "status", "weight"]:
        if field in req:
            setattr(m, field, req[field])
    if "is_default" in req:
        m.is_default = 1 if req["is_default"] else 0
    if "supports_vision" in req:
        m.supports_vision = 1 if req["supports_vision"] else 0
    if "supports_audio" in req:
        m.supports_audio = 1 if req["supports_audio"] else 0
    if "auto_adjust" in req:
        m.auto_adjust = 1 if req["auto_adjust"] else 0
    if "applicable_scenarios" in req:
        m.applicable_scenarios = json.dumps(req["applicable_scenarios"], ensure_ascii=False)
    if "enabled_features" in req:
        m.enabled_features = json.dumps(req["enabled_features"], ensure_ascii=False)
    m.updated_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


@router.delete("/model-configs/{config_id}", response_model=ApiResponse)
async def delete_model_config(config_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """删除模型配置"""
    result = await db.execute(select(ModelConfig).where(ModelConfig.id == config_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="未找到该模型配置")
    await db.delete(m)
    await db.commit()
    return ApiResponse(message="模型配置已删除")


# ==================== Prompt Templates ====================
@router.get("/prompt-templates", response_model=ApiResponse)
async def get_prompt_templates(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(PromptTemplate))
    items = [{"id": p.id, "name": p.name, "scenario": p.scenario, "description": p.description,
              "system_prompt": p.system_prompt, "temperature": p.temperature,
              "max_tokens": p.max_tokens, "status": p.status, "use_count": p.use_count,
              "created_at": p.created_at, "updated_at": p.updated_at}
             for p in result.scalars()]
    return ApiResponse(data=items)


# ==================== Model Call Logs ====================
@router.get("/model-call-logs", response_model=ApiResponse)
async def get_model_call_logs(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    db: AsyncSession = Depends(get_db)
):
    total = (await db.execute(select(func.count()).select_from(ModelCallLog))).scalar()
    # LEFT JOIN model_configs 取显示名称（name），若配置已删除则回退到日志记录的 model_name
    result = await db.execute(
        select(ModelCallLog, ModelConfig.name)
        .outerjoin(ModelConfig, ModelCallLog.model_id == ModelConfig.id)
        .order_by(ModelCallLog.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    items = []
    for l, cfg_name in result:
        display_name = cfg_name or l.model_name or "未知模型"
        items.append({
            "id": l.id, "model_id": l.model_id, "model_name": display_name,
            "prompt_template_id": l.prompt_template_id, "scenario": l.scenario,
            "input_preview": l.input_preview, "output_preview": l.output_preview,
            "tokens_used": l.tokens_used, "response_time": l.response_time,
            "success": bool(l.success), "error_message": l.error_message or "",
            "created_at": l.created_at,
        })
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Model Call Stats ====================
@router.get("/model-call-stats", response_model=ApiResponse)
async def get_model_call_stats(
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """返回今日调用次数和今日平均响应时间"""
    today_prefix = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    # 今日总调用次数
    today_count = (
        await db.execute(
            select(func.count())
            .select_from(ModelCallLog)
            .where(ModelCallLog.created_at.like(f"{today_prefix}%"))
        )
    ).scalar() or 0

    # 今日成功调用的平均响应时间
    avg_result = (
        await db.execute(
            select(func.avg(ModelCallLog.response_time))
            .select_from(ModelCallLog)
            .where(
                ModelCallLog.created_at.like(f"{today_prefix}%"),
                ModelCallLog.success == 1,
                ModelCallLog.response_time > 0,
            )
        )
    ).scalar()

    avg_response_time = round(float(avg_result)) if avg_result else 0

    return ApiResponse(data={
        "today_calls": today_count,
        "avg_response_time": avg_response_time,
    })


# ==================== Per-Model Call Stats ====================
@router.get("/model-call-per-model-stats", response_model=ApiResponse)
async def get_model_call_per_model_stats(
    _admin: User = Depends(_require_admin),
    range: int = Query(30, ge=1, le=365),
    db: AsyncSession = Depends(get_db)
):
    """返回各模型的调用统计（调用次数、Token 消耗、成功率、平均响应时间）"""
    cutoff_date = (datetime.now(timezone.utc) - timedelta(days=range)).strftime("%Y-%m-%d %H:%M:%S")

    # 按模型分组统计，JOIN model_configs 仅保留仍存在的模型
    stats_result = await db.execute(
        select(
            ModelCallLog.model_id,
            ModelConfig.name.label("model_name"),
            func.count().label("call_count"),
            func.sum(ModelCallLog.tokens_used).label("total_tokens"),
            func.avg(ModelCallLog.response_time).label("avg_response_time"),
            func.sum(case((ModelCallLog.success == 1, 1), else_=0)).label("success_count"),
        )
        .join(ModelConfig, ModelCallLog.model_id == ModelConfig.id)  # INNER JOIN 只保留存在的模型
        .where(ModelCallLog.created_at >= cutoff_date)
        .group_by(ModelCallLog.model_id, ModelConfig.name)
        .order_by(func.count().desc())
    )

    model_colors = ["#4F6EF7", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#06b6d4",
                    "#ec4899", "#f97316", "#84cc16", "#6366f1", "#14b8a6", "#e11d48"]

    items = []
    for i, row in enumerate(stats_result):
        call_count = row.call_count
        total_tokens = row.total_tokens or 0
        avg_rt = round(float(row.avg_response_time)) if row.avg_response_time else 0
        success_count = row.success_count or 0
        success_rate = round(success_count / call_count * 100, 1) if call_count > 0 else 0
        items.append({
            "model_name": row.model_name,
            "model_id": row.model_id,
            "call_count": call_count,
            "total_tokens": total_tokens,
            "avg_response_time": avg_rt,
            "success_count": success_count,
            "success_rate": success_rate,
            "color": model_colors[i % len(model_colors)],
        })

    return ApiResponse(data={"items": items, "range_days": range})


# ==================== Sentiment ====================

# 共享常量：情感标签映射
_SENTIMENT_COLORS = {"positive": "#10b981", "negative": "#ef4444", "anxious": "#f59e0b",
                     "angry": "#dc2626", "confused": "#8b5cf6", "neutral": "#6b7280"}
_SENTIMENT_LABELS_CN = {"positive": "积极", "negative": "消极", "anxious": "焦虑",
                        "angry": "愤怒", "confused": "困惑", "neutral": "中性"}
_SENTIMENT_ALL = ["positive", "negative", "anxious", "angry", "neutral", "confused"]
_HIGH_RISK_LABELS = {"negative", "angry", "anxious"}


@router.get("/sentiment", response_model=ApiResponse)
async def get_sentiment_stats(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    seven_days_ago = now - timedelta(days=6)

    # 分布查询：label 分组统计（同时得出 total）
    dist_result = await db.execute(
        select(SentimentRecord.label, func.count()).group_by(SentimentRecord.label)
    )
    dist_rows = list(dist_result)
    total = sum(c for _, c in dist_rows)
    distribution = [
        {"label": _SENTIMENT_LABELS_CN.get(label, label), "value": count,
         "color": _SENTIMENT_COLORS.get(label, "#6b7280")}
        for label, count in dist_rows
    ]

    # 高风险计数：直接从分布结果中求和，避免额外查询
    high_risk_count = sum(c for label, c in dist_rows if label in _HIGH_RISK_LABELS)

    # 今日记录数：使用 date() 函数精确匹配
    today_total = (await db.execute(
        select(func.count()).select_from(SentimentRecord)
        .where(func.date(SentimentRecord.created_at) == today_str)
    )).scalar() or 0

    # 近 7 日趋势（按日期 + 标签双重分组），添加范围限定
    trend_rows = await db.execute(
        select(
            func.date(SentimentRecord.created_at),
            SentimentRecord.label,
            func.count()
        ).where(
            func.date(SentimentRecord.created_at) >= seven_days_ago.strftime("%Y-%m-%d")
        ).group_by(
            func.date(SentimentRecord.created_at),
            SentimentRecord.label
        )
    )
    trend_map: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for d, label, count in trend_rows:
        trend_map[d][label] = count
    trends = []
    for i in range(6, -1, -1):
        day = (now - timedelta(days=i)).strftime("%Y-%m-%d")
        day_data = trend_map.get(day, {})
        entry: dict = {"date": day}
        for lb in _SENTIMENT_ALL:
            entry[lb] = day_data.get(lb, 0)
        trends.append(entry)

    # 最近记录
    recent = await db.execute(
        select(SentimentRecord).order_by(SentimentRecord.created_at.desc()).limit(10)
    )
    records = [{"id": s.id, "user_id": s.user_id, "username": s.username, "session_id": s.session_id,
                "label": s.label, "confidence": s.confidence,
                "keywords": json.loads(s.keywords) if s.keywords else [],
                "text_preview": s.text_preview, "risk_level": s.risk_level, "created_at": s.created_at}
               for s in recent.scalars()]

    return ApiResponse(data={
        "total": total, "today_total": today_total,
        "distribution": distribution, "trends": trends,
        "high_risk_count": high_risk_count, "recent_records": records,
    })


# ==================== Self-Learning ====================
@router.get("/self-learn/tasks", response_model=ApiResponse)
async def get_self_learn_tasks(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).order_by(SelfLearnTask.created_at.desc()))
    items = [{"id": t.id, "name": t.name, "model_id": t.model_id, "model_name": t.model_name,
              "source_types": json.loads(t.source_types) if t.source_types else [],
              "source_filter": t.source_filter, "generation_count": t.generation_count,
              "temperature": t.temperature, "top_p": t.top_p, "status": t.status,
              "enabled": bool(t.enabled), "version": t.version,
              "total_generated": t.total_generated, "total_reviewed": t.total_reviewed,
              "total_approved": t.total_approved, "total_rejected": t.total_rejected,
              "created_at": t.created_at, "started_at": t.started_at or "",
              "completed_at": t.completed_at or "", "error_message": t.error_message or ""}
             for t in result.scalars()]
    return ApiResponse(data=items)


@router.get("/self-learn/reviews", response_model=ApiResponse)
async def get_self_learn_reviews(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    task_id: str = Query(""), status: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(SelfLearnReview)
    if task_id:
        query = query.where(SelfLearnReview.task_id == task_id)
    if status:
        query = query.where(SelfLearnReview.status == status)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(SelfLearnReview.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": r.id, "task_id": r.task_id, "task_name": r.task_name, "version": r.version,
              "generated_type": r.generated_type, "ai_score": r.ai_score,
              "ai_evaluation": r.ai_evaluation, "contamination_risk": r.contamination_risk,
              "risk_reason": r.risk_reason, "status": r.status,
              "reviewed_by": r.reviewed_by, "reviewed_at": r.reviewed_at or "",
              "review_comment": r.review_comment or "", "created_at": r.created_at,
              "source_ids": json.loads(r.source_ids) if r.source_ids else [],
              "source_names": json.loads(r.source_names) if r.source_names else [],
              "generated_data": json.loads(r.generated_data) if r.generated_data else {},
              "original_data": json.loads(r.original_data) if r.original_data else []}
             for r in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.get("/self-learn/materials", response_model=ApiResponse)
async def get_self_learn_materials(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    type: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(SelfLearnMaterial)
    if type:
        query = query.where(SelfLearnMaterial.type == type)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(SelfLearnMaterial.merged_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": m.id, "review_item_id": m.review_item_id, "version": m.version, "type": m.type,
              "content": json.loads(m.content) if m.content else {},
              "source_task_id": m.source_task_id, "source_task_name": m.source_task_name,
              "source_version": m.source_version, "merged_to": m.merged_to,
              "merged_at": m.merged_at, "merged_by": m.merged_by,
              "is_active": bool(m.is_active), "rollback_version": m.rollback_version or "",
              "fingerprint": m.fingerprint} for m in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Activities ====================
@router.get("/activities", response_model=ApiResponse)
async def get_activities(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), status: str = Query(""), type: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(Activity)
    if keyword:
        query = query.where(Activity.name.contains(keyword))
    if status:
        query = query.where(Activity.status == status)
    if type:
        query = query.where(Activity.type == type)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(Activity.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": a.id, "name": a.name, "type": a.type, "status": a.status,
              "description": a.description, "cover_color": a.cover_color,
              "start_time": a.start_time, "end_time": a.end_time,
              "reward_points": a.reward_points, "max_participants": a.max_participants,
              "current_participants": a.current_participants,
              "rules": json.loads(a.rules) if a.rules else [],
              "target_audience": a.target_audience, "created_by": a.created_by,
              "featured": bool(a.featured), "created_at": a.created_at, "updated_at": a.updated_at}
             for a in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Scenarios CRUD ====================
@router.get("/scenarios/{scenario_id}", response_model=ApiResponse)
async def admin_get_scenario(scenario_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Scenario).where(Scenario.id == scenario_id))
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="未找到")
    # 诈骗类型名
    ft_result = await db.execute(select(FraudType.name).where(FraudType.id == s.fraud_type_id))
    ft_name = ft_result.scalar() or ""
    # 步骤 + 选项
    steps_result = await db.execute(
        select(ScenarioStep).where(ScenarioStep.scenario_id == s.id).order_by(ScenarioStep.step_order)
    )
    steps = []
    for step in steps_result.scalars():
        choices_result = await db.execute(
            select(ScenarioChoice).where(ScenarioChoice.step_id == step.id).order_by(ScenarioChoice.choice_label)
        )
        choices = [{"id": c.id, "choice_label": c.choice_label, "text": c.text,
                    "is_correct": bool(c.is_correct), "feedback": c.feedback, "points": c.points}
                   for c in choices_result.scalars()]
        steps.append({"id": step.id, "step_order": step.step_order, "narrative": step.narrative,
                      "scammer_message": step.scammer_message, "question": step.question, "choices": choices})
    return ApiResponse(data={"id": s.id, "title": s.title, "fraud_type_id": s.fraud_type_id,
                              "fraud_type_name": ft_name, "emoji": s.emoji, "difficulty": s.difficulty,
                              "description": s.description, "total_points": s.total_points,
                              "estimated_minutes": s.estimated_minutes, "completion_message": s.completion_message,
                              "play_count": s.play_count, "complete_count": s.complete_count,
                              "avg_score": s.avg_score, "status": s.status, "steps": steps,
                              "created_at": s.created_at, "updated_at": s.updated_at})


@router.post("/scenarios", response_model=ApiResponse)
async def create_scenario(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """创建情景模拟（含步骤和选项）"""
    import uuid as _uuid
    scenario_id = _uuid.uuid4().hex[:12]
    s = Scenario(
        id=scenario_id,
        title=req.get("title", ""),
        fraud_type_id=req.get("fraud_type_id", ""),
        emoji=req.get("emoji", "🎭"),
        difficulty=req.get("difficulty", "medium"),
        description=req.get("description", ""),
        total_points=req.get("total_points", 100),
        estimated_minutes=req.get("estimated_minutes", 5),
        completion_message=req.get("completion_message", ""),
        status=req.get("status", "active"),
        created_at=now_str(),
        updated_at=now_str(),
    )
    db.add(s)
    # 创建步骤和选项
    for step_data in req.get("steps", []):
        step_id = _uuid.uuid4().hex[:12]
        step = ScenarioStep(
            id=step_id, scenario_id=scenario_id,
            step_order=step_data.get("step_order", 1),
            narrative=step_data.get("narrative", ""),
            scammer_message=step_data.get("scammer_message", ""),
            question=step_data.get("question", ""),
        )
        db.add(step)
        for choice_data in step_data.get("choices", []):
            choice = ScenarioChoice(
                id=_uuid.uuid4().hex[:12], step_id=step_id,
                choice_label=choice_data.get("choice_label", "A"),
                text=choice_data.get("text", ""),
                is_correct=1 if choice_data.get("is_correct") else 0,
                feedback=choice_data.get("feedback", ""),
                points=choice_data.get("points", 0),
            )
            db.add(choice)
    await db.commit()
    return ApiResponse(data={"id": scenario_id}, message="创建成功")


@router.put("/scenarios/{scenario_id}", response_model=ApiResponse)
async def update_scenario(scenario_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Scenario).where(Scenario.id == scenario_id))
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["title", "difficulty", "description", "total_points", "estimated_minutes",
                  "status", "emoji", "fraud_type_id", "completion_message"]:
        if field in req:
            setattr(s, field, req[field])
    s.updated_at = now_str()

    # 如果传了 steps，则全量替换步骤和选项
    if "steps" in req:
        import uuid as _uuid
        # 删除旧步骤（级联删除选项）
        old_steps = await db.execute(select(ScenarioStep).where(ScenarioStep.scenario_id == scenario_id))
        for old_step in old_steps.scalars():
            old_choices = await db.execute(select(ScenarioChoice).where(ScenarioChoice.step_id == old_step.id))
            for oc in old_choices.scalars():
                await db.delete(oc)
            await db.delete(old_step)
        # 创建新步骤
        for step_data in req["steps"]:
            step_id = _uuid.uuid4().hex[:12]
            step = ScenarioStep(
                id=step_id, scenario_id=scenario_id,
                step_order=step_data.get("step_order", 1),
                narrative=step_data.get("narrative", ""),
                scammer_message=step_data.get("scammer_message", ""),
                question=step_data.get("question", ""),
            )
            db.add(step)
            for choice_data in step_data.get("choices", []):
                choice = ScenarioChoice(
                    id=_uuid.uuid4().hex[:12], step_id=step_id,
                    choice_label=choice_data.get("choice_label", "A"),
                    text=choice_data.get("text", ""),
                    is_correct=1 if choice_data.get("is_correct") else 0,
                    feedback=choice_data.get("feedback", ""),
                    points=choice_data.get("points", 0),
                )
                db.add(choice)

    await db.commit()
    return ApiResponse(message="更新成功")


@router.delete("/scenarios/{scenario_id}", response_model=ApiResponse)
async def delete_scenario(scenario_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Scenario).where(Scenario.id == scenario_id))
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="未找到")
    # 级联删除步骤和选项
    steps = await db.execute(select(ScenarioStep).where(ScenarioStep.scenario_id == scenario_id))
    for step in steps.scalars():
        choices = await db.execute(select(ScenarioChoice).where(ScenarioChoice.step_id == step.id))
        for c in choices.scalars():
            await db.delete(c)
        await db.delete(step)
    await db.delete(s)
    await db.commit()
    return ApiResponse(message="删除成功")


# ==================== Risk Detections Update ====================
@router.put("/risk-detections/{detection_id}", response_model=ApiResponse)
async def update_risk_detection(detection_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(RiskDetection).where(RiskDetection.id == detection_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["status", "action", "risk_level"]:
        if field in req:
            setattr(r, field, req[field])
    await db.commit()
    return ApiResponse(message="更新成功")


# ==================== Risk Rules Create ====================
@router.post("/risk-rules", response_model=ApiResponse)
async def create_risk_rule(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    import re as _re
    pattern = (req.get("pattern") or "").strip()
    name = (req.get("name") or "").strip()
    if not name or not pattern:
        raise HTTPException(status_code=400, detail="规则名称和匹配模式不能为空")
    # 校验正则合法性，避免存入非法 pattern 导致检测时报错
    try:
        _re.compile(pattern)
    except _re.error as e:
        raise HTTPException(status_code=400, detail=f"匹配模式不是合法的正则表达式: {str(e)[:80]}")

    rule = RiskRule(
        name=name,
        pattern=pattern,
        level=req.get("level", "medium"),
        fraud_type=req.get("fraud_type", "通用"),
        intent_type=req.get("intent_type", "keyword"),
        message=req.get("message", ""),
        status=req.get("status", "active"),
        hit_count=0,
        precision=req.get("precision", 0) or 0,
        created_at=now_str(),
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return ApiResponse(data={"id": rule.id}, message="新增成功")


# ==================== Risk Rules Update ====================
@router.put("/risk-rules/{rule_id}", response_model=ApiResponse)
async def update_risk_rule(rule_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    import re as _re
    result = await db.execute(select(RiskRule).where(RiskRule.id == rule_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    # 若更新 pattern，先校验正则合法性
    if "pattern" in req and req["pattern"]:
        try:
            _re.compile(req["pattern"])
        except _re.error as e:
            raise HTTPException(status_code=400, detail=f"匹配模式不是合法的正则表达式: {str(e)[:80]}")
    for field in ["name", "pattern", "level", "fraud_type", "intent_type", "message", "status", "precision"]:
        if field in req:
            setattr(r, field, req[field])
    await db.commit()
    return ApiResponse(message="更新成功")


# ==================== Risk Rules Delete ====================
@router.delete("/risk-rules/{rule_id}", response_model=ApiResponse)
async def delete_risk_rule(rule_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(RiskRule).where(RiskRule.id == rule_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    await db.delete(r)
    await db.commit()
    return ApiResponse(message="已删除")


# ==================== Model Config Test ====================
@router.post("/model-configs/{config_id}/test", response_model=ApiResponse)
async def test_model_config(config_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """测试已保存模型的连通性"""
    import time as _time
    import httpx

    result = await db.execute(select(ModelConfig).where(ModelConfig.id == config_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="未找到")
    if not m.api_endpoint:
        raise HTTPException(status_code=400, detail="请先配置 API Endpoint")
    provider = (m.provider or "").lower()
    if not m.api_key and provider != "ollama":
        raise HTTPException(status_code=400, detail="请先配置 API Key")

    payload = {
        "model": m.model_name or "default",
        "messages": [{"role": "user", "content": "Hi"}],
        "max_tokens": 5,
        "temperature": 0,
    }
    if provider == "ollama":
        headers = {"Content-Type": "application/json"}
    else:
        headers = {"Authorization": f"Bearer {m.api_key}", "Content-Type": "application/json"}
    start = _time.time()
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(m.api_endpoint, json=payload, headers=headers)
        elapsed_ms = round((_time.time() - start) * 1000)
        if resp.status_code == 200:
            m.status = "connected"
            m.response_time = elapsed_ms
            m.last_test_at = now_str()
            await db.commit()
            return ApiResponse(data={"status": "connected", "last_test_at": m.last_test_at, "response_time": elapsed_ms},
                               message=f"连接成功 ({elapsed_ms}ms)")
        else:
            m.status = "error"
            m.response_time = elapsed_ms
            m.last_test_at = now_str()
            await db.commit()
            return ApiResponse(data={"status": "error", "last_test_at": m.last_test_at, "response_time": elapsed_ms},
                               message=f"HTTP {resp.status_code}")
    except Exception as e:
        elapsed_ms = round((_time.time() - start) * 1000)
        m.status = "error"
        m.response_time = elapsed_ms
        m.last_test_at = now_str()
        await db.commit()
        return ApiResponse(data={"status": "error", "last_test_at": m.last_test_at, "response_time": elapsed_ms},
                           message=f"连接失败: {str(e)[:100]}")


@router.post("/model-configs/{config_id}/disconnect", response_model=ApiResponse)
async def disconnect_model_config(config_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """手动断开模型连接"""
    result = await db.execute(select(ModelConfig).where(ModelConfig.id == config_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="未找到")
    m.status = "disconnected"
    m.response_time = 0
    await db.commit()
    return ApiResponse(message="已断开连接")


@router.post("/model-configs/recalc-weights", response_model=ApiResponse)
async def recalc_model_weights(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """手动重新计算所有开启 auto_adjust 的模型权重并持久化到数据库"""
    from services.chat_service import _auto_adjust_weights

    result = await db.execute(select(ModelConfig))
    all_models = result.scalars().all()
    auto_models = [m for m in all_models if m.auto_adjust == 1]

    if not auto_models:
        return ApiResponse(message="当前没有开启自动调整的模型")

    adjusted = await _auto_adjust_weights(db, auto_models)

    # 持久化到数据库
    items = []
    for m in auto_models:
        new_weight = adjusted.get(m.id, m.weight)
        m.weight = new_weight
        m.updated_at = now_str()
        items.append({
            "id": m.id,
            "name": m.name,
            "model_name": m.model_name,
            "old_weight": m.weight,  # 已更新，这里记录相同值
            "new_weight": new_weight,
        })

    await db.commit()

    return ApiResponse(data={
        "items": [{"id": m.id, "name": m.name, "model_name": m.model_name,
                    "weight": adjusted.get(m.id, m.weight)}
                  for m in auto_models],
        "count": len(auto_models),
    }, message=f"已重新计算 {len(auto_models)} 个模型的权重")


@router.post("/model-configs/test", response_model=ApiResponse)
async def test_model_config_connection(req: dict, _admin: User = Depends(_require_admin)):
    """测试模型连通性（新增模型时使用，无需先保存）"""
    import time as _time
    import httpx

    api_endpoint = req.get("api_endpoint", "").strip()
    api_key = req.get("api_key", "").strip()
    model_name = req.get("model_name", "").strip()
    provider = req.get("provider", "").lower().strip()
    supports_vision = req.get("supports_vision", False)
    supports_audio = req.get("supports_audio", False)

    if not api_endpoint:
        raise HTTPException(status_code=400, detail="请填写 API Endpoint")
    if not api_key and provider != "ollama":
        raise HTTPException(status_code=400, detail="请填写 API Key")

    # 1x1 透明 PNG 的 base64（用于测试图片识别能力）
    TINY_PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

    # 构造测试请求体（OpenAI 兼容格式）
    if supports_vision:
        # 多模态测试：发送图片+文本
        payload = {
            "model": model_name or "default",
            "messages": [{
                "role": "user",
                "content": [
                    {"type": "text", "text": "Describe this image briefly."},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{TINY_PNG_BASE64}"}},
                ]
            }],
            "max_tokens": 20,
            "temperature": 0,
        }
    else:
        payload = {
            "model": model_name or "default",
            "messages": [{"role": "user", "content": "Hi"}],
            "max_tokens": 5,
            "temperature": 0,
        }

    # 构建结果消息
    capabilities = []
    if supports_vision:
        capabilities.append("图片识别")
    if supports_audio:
        capabilities.append("语音识别（仅标记，未实际测试）")
    cap_msg = f"（已测试: {', '.join(capabilities)}）" if capabilities else ""
    if provider == "ollama":
        headers = {"Content-Type": "application/json"}
    else:
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    start = _time.time()
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(api_endpoint, json=payload, headers=headers)
        elapsed_ms = round((_time.time() - start) * 1000)
        if resp.status_code == 200:
            return ApiResponse(data={"status": "connected", "response_time": elapsed_ms},
                               message=f"连接成功 ({elapsed_ms}ms){cap_msg}")
        elif resp.status_code == 401 or resp.status_code == 403:
            return ApiResponse(data={"status": "error", "response_time": elapsed_ms},
                               message="API Key 无效或无权访问")
        elif resp.status_code == 404:
            return ApiResponse(data={"status": "error", "response_time": elapsed_ms},
                               message="Endpoint 地址无效 (404)，请确认 API 地址填写正确，是否遗漏了 /v1/chat/completions 等路径")
        else:
            content_type = resp.headers.get("content-type", "")
            if "html" in content_type.lower():
                return ApiResponse(data={"status": "error", "response_time": elapsed_ms},
                                   message=f"返回了网页而非 API 数据 (HTTP {resp.status_code})，请检查 Endpoint 地址")
            body = resp.text[:200]
            return ApiResponse(data={"status": "error", "response_time": elapsed_ms},
                               message=f"HTTP {resp.status_code}: {body}")
    except httpx.TimeoutException:
        elapsed_ms = round((_time.time() - start) * 1000)
        return ApiResponse(data={"status": "error", "response_time": elapsed_ms},
                           message="连接超时，请检查 Endpoint 是否正确")
    except httpx.ConnectError:
        elapsed_ms = round((_time.time() - start) * 1000)
        return ApiResponse(data={"status": "error", "response_time": elapsed_ms},
                           message="无法连接，请检查 Endpoint 地址")
    except Exception as e:
        elapsed_ms = round((_time.time() - start) * 1000)
        return ApiResponse(data={"status": "error", "response_time": elapsed_ms},
                           message=f"测试失败: {str(e)[:200]}")


# ==================== Prompt Template Update ====================
@router.put("/prompt-templates/{template_id}", response_model=ApiResponse)
async def update_prompt_template(template_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(PromptTemplate).where(PromptTemplate.id == template_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["name", "scenario", "description", "system_prompt", "temperature", "max_tokens", "status"]:
        if field in req:
            setattr(p, field, req[field])
    p.updated_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


@router.post("/prompt-templates", response_model=ApiResponse)
async def create_prompt_template(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """手动创建 Prompt 模板"""
    name = req.get("name", "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="模板名称不能为空")
    p = PromptTemplate(
        name=name,
        scenario=req.get("scenario", "反诈劝阻").strip(),
        description=req.get("description", "").strip(),
        system_prompt=req.get("system_prompt", "").strip(),
        temperature=req.get("temperature", 0.7),
        max_tokens=req.get("max_tokens", 2048),
        status="active",
        use_count=0,
        created_at=now_str(),
        updated_at=now_str(),
    )
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return ApiResponse(data={"id": p.id, "name": p.name, "scenario": p.scenario,
                              "description": p.description, "system_prompt": p.system_prompt,
                              "temperature": p.temperature, "max_tokens": p.max_tokens,
                              "status": p.status, "use_count": p.use_count,
                              "created_at": p.created_at, "updated_at": p.updated_at},
                       message="创建成功")


@router.delete("/prompt-templates/{template_id}", response_model=ApiResponse)
async def delete_prompt_template(template_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """删除 Prompt 模板"""
    result = await db.execute(select(PromptTemplate).where(PromptTemplate.id == template_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="未找到")
    await db.delete(p)
    await db.commit()
    return ApiResponse(message="删除成功")


@router.post("/prompt-templates/generate", response_model=ApiResponse)
async def generate_prompt_template(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """使用大模型生成 Prompt 模板"""
    model_config_id = req.get("model_config_id", "").strip()
    scenario = req.get("scenario", "反诈劝阻").strip()
    user_requirement = req.get("requirement", "").strip()

    if not model_config_id:
        raise HTTPException(status_code=400, detail="请选择模型")
    if not user_requirement:
        raise HTTPException(status_code=400, detail="请输入需求描述")

    # 获取模型配置
    result = await db.execute(select(ModelConfig).where(ModelConfig.id == model_config_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="模型配置未找到")
    if not m.api_endpoint or not m.api_key:
        raise HTTPException(status_code=400, detail="所选模型尚未配置 API Endpoint/Key")

    gen = await _generate_one_prompt_template(m, scenario, user_requirement)
    if not gen.get("success"):
        return ApiResponse(code=-1, message=gen.get("error", "生成失败"))

    return ApiResponse(data={
        "name": gen.get("name"),
        "description": gen.get("description"),
        "system_prompt": gen.get("system_prompt"),
        "temperature": gen.get("temperature", 0.7),
        "max_tokens": gen.get("max_tokens", 2048),
        "response_time": gen.get("response_time", 0),
    }, message=f"生成成功 ({gen.get('response_time', 0)}ms)")


def _parse_llm_json(content: str, scenario: str) -> dict | None:
    """健壮解析大模型返回的 JSON。
    大模型常返回含未转义换行符的 JSON（如 system_prompt 含多行文本），
    导致 json.loads 失败。此函数优先标准解析，失败则降级为字段提取。
    """
    import re

    content = content.strip()

    # 尝试标准解析
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        pass

    # 降级：正则逐字段提取，容许多行 system_prompt
    result: dict = {}

    # 简单字段 — 值一定不包含换行
    for field, pattern, default, cast in [
        ("name", r'"name"\s*:\s*"([^"]*)"', f"{scenario}模板", str),
        ("description", r'"description"\s*:\s*"([^"]*)"', "", str),
        ("temperature", r'"temperature"\s*:\s*([0-9.]+)', 0.7, float),
        ("max_tokens", r'"max_tokens"\s*:\s*([0-9]+)', 2048, int),
    ]:
        m = re.search(pattern, content)
        try:
            result[field] = cast(m.group(1)) if m else default
        except (ValueError, TypeError):
            result[field] = default

    # system_prompt — 可能包含换行，提取 "system_prompt": " 到下一个 JSON 键之前的内容
    sp_start = content.find('"system_prompt"')
    if sp_start >= 0:
        # 找到值起始: 冒号后的第一个引号
        colon_pos = content.find(':', sp_start)
        if colon_pos >= 0:
            val_start = content.find('"', colon_pos)
            if val_start >= 0:
                val_start += 1  # 跳过开始引号
                # 找到值结束: 下一个字段的引号 或 JSON 结尾
                # 从后往前找更好：找 "temperature" 或 "max_tokens" 的位置
                next_keys = []
                for k in ['"temperature"', '"max_tokens"', '"name"', '"description"']:
                    pos = content.find(k, val_start)
                    if pos >= 0:
                        next_keys.append(pos)
                if next_keys:
                    val_end = min(next_keys)
                    # 向前回退到最后一个引号
                    end_quote = content.rfind('"', val_start, val_end)
                    if end_quote > val_start:
                        result["system_prompt"] = content[val_start:end_quote].strip()
                    else:
                        result["system_prompt"] = content[val_start:val_end].rstrip('" \t\n\r,').strip()
                else:
                    # 没找到后续字段，取到末尾
                    result["system_prompt"] = content[val_start:].rstrip('"} \t\n\r').strip()

    if "system_prompt" not in result or not result["system_prompt"]:
        # 最后一招：正则匹配（非贪婪，可能截断）
        sp_m = re.search(r'"system_prompt"\s*:\s*"(.+)"', content, re.DOTALL)
        if sp_m:
            result["system_prompt"] = sp_m.group(1).strip()
        else:
            result["system_prompt"] = ""

    return result if result.get("system_prompt") or result.get("name") != f"{scenario}模板" else None


async def _generate_one_prompt_template(
    m: ModelConfig, scenario: str, requirement: str,
) -> dict:
    """调用模型为单个场景生成 Prompt 模板（返回结果字典），不操作数据库"""
    import time as _time
    import httpx

    provider = (m.provider or "").lower()

    meta_prompt = f"""你是一个专业的 Prompt 工程师，请为"智盾反诈教育平台"的"{scenario}"场景生成一个 System Prompt 模板。

需求描述：{requirement}

要求：
1. 生成的内容为该场景下 AI 助手应遵循的 System Prompt
2. 使用 {{变量名}} 作为动态占位符，常用变量：{{user_input}}、{{fraud_type}}、{{risk_level}}
3. 语气专业、温和、有说服力，适合反诈劝阻场景
4. System Prompt 应简洁有效，300-800字

请只返回 JSON 格式（不要包裹在代码块中）：
{{"name": "模板名称(10字以内)", "description": "模板简介(30字以内)", "system_prompt": "System Prompt 内容", "temperature": 0.7, "max_tokens": 2048}}"""

    # ---- 构造请求：按不同提供商适配 ----
    # max_tokens 默认 4096，为支持推理模型（如 deepseek-r1）的 reasoning_content 留出空间
    _mc_max_tokens = getattr(m, "max_tokens", 4096) or 4096
    _gen_max_tokens = max(_mc_max_tokens, 4096)  # 生成时至少 4096

    if provider == "anthropic":
        # Anthropic 原生 Messages API
        payload = {
            "model": m.model_name or "claude-3-5-sonnet-20241022",
            "messages": [{"role": "user", "content": meta_prompt}],
            "max_tokens": 1500,  # Anthropic 不支持 reasoning，保持较小值
            "temperature": 0.5,
        }
        headers = {
            "x-api-key": m.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
    else:
        # OpenAI 兼容格式（openai / qwen / glm / deepseek / hunyuan / custom）
        # 使用配置的 max_tokens，推理模型需要更多 token 给 reasoning_content
        payload = {
            "model": m.model_name or "default",
            "messages": [{"role": "user", "content": meta_prompt}],
            "max_tokens": _gen_max_tokens,
            "temperature": 0.5,
        }
        headers = {"Authorization": f"Bearer {m.api_key}", "Content-Type": "application/json"}

    start = _time.time()
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(m.api_endpoint, json=payload, headers=headers)
    except httpx.TimeoutException:
        return {"success": False, "scenario": scenario, "error": "连接超时"}
    except httpx.ConnectError:
        return {"success": False, "scenario": scenario, "error": "无法连接模型服务"}
    except Exception as e:
        return {"success": False, "scenario": scenario, "error": f"请求失败: {str(e)[:150]}"}

    elapsed_ms = round((_time.time() - start) * 1000)

    if resp.status_code != 200:
        err_body = resp.text[:200]
        return {"success": False, "scenario": scenario, "error": f"HTTP {resp.status_code}: {err_body}"}

    body = resp.json()

    # ---- 解析响应：按不同提供商适配 ----
    content = ""
    reasoning_content = ""
    finish_reason = ""
    if provider == "anthropic":
        # Anthropic: content 是数组 [{type: "text", text: "..."}]
        content_list = body.get("content", [])
        if isinstance(content_list, list):
            for item in content_list:
                if isinstance(item, dict) and item.get("type") == "text":
                    content += item.get("text", "")
    else:
        # OpenAI 兼容格式
        choices = body.get("choices", [])
        if choices:
            msg = choices[0].get("message", {})
            content = msg.get("content", "") or ""
            reasoning_content = msg.get("reasoning_content", "") or ""
            finish_reason = choices[0].get("finish_reason", "") or ""

    if not content:
        # 检查是否因 max_tokens 不够被截断（推理模型常见：reasoning_content 用光了 token）
        if finish_reason == "length":
            reason_len = len(reasoning_content) if reasoning_content else 0
            hint = (
                f"模型输出因 max_tokens 限制被截断（finish_reason=length）。"
                f"reasoning_content 已用 {reason_len} 字符但 content 为空，"
                f"请增大 max_tokens（当前 {_gen_max_tokens}），或使用非推理模型。"
            )
            return {"success": False, "scenario": scenario, "error": hint}

        # 回退：如果有 reasoning_content 但 content 为空，尝试从推理内容中提取 JSON
        if reasoning_content:
            parsed_from_reasoning = _parse_llm_json(reasoning_content.strip(), scenario)
            if parsed_from_reasoning:
                return {
                    "success": True,
                    "scenario": scenario,
                    "name": parsed_from_reasoning.get("name", f"{scenario}模板"),
                    "description": parsed_from_reasoning.get("description", ""),
                    "system_prompt": parsed_from_reasoning.get("system_prompt", ""),
                    "temperature": parsed_from_reasoning.get("temperature", 0.7),
                    "max_tokens": parsed_from_reasoning.get("max_tokens", 2048),
                    "response_time": elapsed_ms,
                }

        # 完全无法解析：返回原始响应前200字符帮助排查
        raw_preview = json.dumps(body, ensure_ascii=False)[:200] if isinstance(body, dict) else str(body)[:200]
        return {"success": False, "scenario": scenario, "error": f"模型返回为空，原始响应: {raw_preview}"}

    content = content.strip()
    if content.startswith("```"):
        parts = content.split("\n", 1)
        content = parts[-1] if len(parts) > 1 else content
        if content.endswith("```"):
            content = content[:-3].strip()
        elif "```" in content:
            content = content.rsplit("```", 1)[0].strip()

    # 解析模型返回的 JSON — 大模型可能返回含未转义换行的 JSON
    parsed = _parse_llm_json(content, scenario)
    if not parsed:
        return {"success": False, "scenario": scenario, "error": f"解析失败: {content[:100]}", "raw": content[:200]}

    return {
        "success": True,
        "scenario": scenario,
        "name": parsed.get("name", f"{scenario}模板"),
        "description": parsed.get("description", ""),
        "system_prompt": parsed.get("system_prompt", ""),
        "temperature": parsed.get("temperature", 0.7),
        "max_tokens": parsed.get("max_tokens", 2048),
        "response_time": elapsed_ms,
    }


@router.post("/prompt-templates/initialize", response_model=ApiResponse)
async def initialize_prompt_templates(
    req: dict,
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db),
):
    """一键初始化所有场景的 Prompt 模板（支持多模型并行加速）"""
    import asyncio

    # 兼容单/多模型：model_config_id 或 model_config_ids
    model_ids_raw = req.get("model_config_ids") or [req.get("model_config_id", "").strip()]
    if isinstance(model_ids_raw, str):
        model_ids_raw = [model_ids_raw]
    model_ids = [mid.strip() for mid in model_ids_raw if mid and str(mid).strip()]
    if not model_ids:
        raise HTTPException(status_code=400, detail="请至少选择一个模型")

    # 获取所有选中的模型
    result = await db.execute(select(ModelConfig).where(ModelConfig.id.in_(model_ids)))
    models = result.scalars().all()
    if not models:
        raise HTTPException(status_code=404, detail="未找到所选模型")
    model_map = {m.id: m for m in models}
    # 校验每个模型都有 endpoint/key
    for mid in model_ids:
        m = model_map.get(mid)
        if not m:
            raise HTTPException(status_code=400, detail=f"模型 {mid} 未找到")
        if not m.api_endpoint or not m.api_key:
            raise HTTPException(status_code=400, detail=f"模型 {m.name} 尚未配置 API Endpoint/Key")

    # 预定义各场景的内置需求描述
    SCENARIOS_CONFIG = [
        {"scenario": "反诈劝阻",
         "requirement": "需要一段劝阻诈骗受害者的话术模板，语气温和坚定，能帮助用户意识到被骗并停止转账"},
        {"scenario": "知识问答",
         "requirement": "需要回答用户关于刷单、杀猪盘、冒充公检法等常见诈骗手段的问题，提供准确易懂的解答"},
        {"scenario": "风险研判",
         "requirement": "需要对用户描述的可疑情况（如陌生链接、异常转账请求等）进行风险评估并给出建议"},
        {"scenario": "情景模拟",
         "requirement": "需要模拟真实诈骗场景对话，让用户在与AI助手的互动中学习如何识别和应对诈骗"},
        {"scenario": "举报处理",
         "requirement": "需要引导用户提供举报信息（如诈骗电话、链接、账号等），并对举报内容进行分类记录"},
        {"scenario": "情感分析",
         "requirement": "需要分析用户在遭遇诈骗后的情绪状态（焦虑、愤怒、沮丧等），提供针对性的心理安抚建议"},
    ]

    # 查询已存在的模板场景，避免重复生成
    existing_result = await db.execute(
        select(PromptTemplate.scenario).where(
            PromptTemplate.scenario.in_([s["scenario"] for s in SCENARIOS_CONFIG])
        )
    )
    existing_scenarios = set(existing_result.scalars().all())

    # 需要生成的场景
    tasks_to_gen: list[tuple[int, dict, ModelConfig]] = []
    skipped_results: list[dict] = []
    idx = 0
    for sc in SCENARIOS_CONFIG:
        if sc["scenario"] in existing_scenarios:
            skipped_results.append({
                "scenario": sc["scenario"], "status": "skipped",
                "name": "已有模板", "model_used": "-",
            })
        else:
            assigned_model = models[idx % len(models)]
            tasks_to_gen.append((idx, sc, assigned_model))
            idx += 1

    # 并行生成（asyncio.gather）
    async def _gen_one(idx: int, sc: dict, m: ModelConfig) -> dict:
        gen = await _generate_one_prompt_template(m, sc["scenario"], sc["requirement"])
        gen["_idx"] = idx
        gen["_model_name"] = m.name
        return gen

    generated_results: list[dict] = []
    if tasks_to_gen:
        coros = [_gen_one(i, sc, m) for i, sc, m in tasks_to_gen]
        raw_results = await asyncio.gather(*coros, return_exceptions=True)

        for gen in raw_results:
            if isinstance(gen, Exception):
                generated_results.append({
                    "scenario": "未知", "status": "failed",
                    "error": str(gen)[:150],
                })
                continue
            if gen.get("success"):
                p = PromptTemplate(
                    name=gen["name"], scenario=gen["scenario"],
                    description=gen["description"], system_prompt=gen["system_prompt"],
                    temperature=gen["temperature"], max_tokens=gen["max_tokens"],
                    status="active", use_count=0,
                    created_at=now_str(), updated_at=now_str(),
                )
                db.add(p)
                await db.flush()
                generated_results.append({
                    "id": p.id, "scenario": gen["scenario"],
                    "name": gen["name"], "description": gen["description"],
                    "response_time": gen.get("response_time", 0),
                    "status": "generated",
                    "model_used": gen.get("_model_name", ""),
                })
            else:
                generated_results.append({
                    "scenario": gen.get("scenario", "未知"),
                    "status": "failed",
                    "error": gen.get("error", "未知错误"),
                    "model_used": gen.get("_model_name", ""),
                })

    await db.commit()

    # 合并结果：先 skipped，再 generated
    all_results = skipped_results + generated_results
    succeeded = sum(1 for r in generated_results if r["status"] == "generated")
    skipped = len(skipped_results)
    failed = sum(1 for r in generated_results if r["status"] == "failed")
    return ApiResponse(
        data={"items": all_results, "total": len(all_results),
              "succeeded": succeeded, "skipped": skipped, "failed": failed,
              "models_used": len(models)},
        message=f"初始化完成（{len(models)} 个模型并行）：生成 {succeeded} 个，跳过 {skipped} 个，失败 {failed} 个",
    )


# ==================== Self-Learn CRUD ====================
@router.get("/self-learn/tasks/{task_id}", response_model=ApiResponse)
async def get_self_learn_task(task_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    return ApiResponse(data={"id": t.id, "name": t.name, "model_id": t.model_id, "model_name": t.model_name,
                              "source_types": json.loads(t.source_types) if t.source_types else [],
                              "source_filter": t.source_filter, "generation_count": t.generation_count,
                              "temperature": t.temperature, "top_p": t.top_p, "status": t.status,
                              "enabled": bool(t.enabled), "version": t.version,
                              "total_generated": t.total_generated, "total_reviewed": t.total_reviewed,
                              "total_approved": t.total_approved, "total_rejected": t.total_rejected,
                              "created_at": t.created_at, "started_at": t.started_at or "",
                              "completed_at": t.completed_at or "", "error_message": t.error_message or ""})


def _get_req_field(req: dict, *keys: str, default=None):
    """从请求体中读取字段，兼容 camelCase 和 snake_case 两种命名"""
    for k in keys:
        if k in req:
            return req[k]
    return default

@router.put("/self-learn/tasks/{task_id}", response_model=ApiResponse)
async def update_self_learn_task(task_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["name", "source_filter", "temperature", "top_p", "status", "version"]:
        if field in req:
            setattr(t, field, req[field])
    # 兼容 camelCase / snake_case
    t.model_id = _get_req_field(req, "model_id", "modelId", default=t.model_id)
    t.model_name = _get_req_field(req, "model_name", "modelName", default=t.model_name)
    gen_count = _get_req_field(req, "generation_count", "generationCount")
    if gen_count is not None:
        t.generation_count = gen_count
    enabled_val = _get_req_field(req, "enabled")
    if enabled_val is not None:
        t.enabled = 1 if enabled_val else 0
    if "source_types" in req:
        t.source_types = json.dumps(req["source_types"], ensure_ascii=False)
    elif "sourceTypes" in req:
        t.source_types = json.dumps(req["sourceTypes"], ensure_ascii=False)
    await db.commit()
    return ApiResponse(data={
        "id": t.id, "name": t.name, "model_id": t.model_id, "model_name": t.model_name,
        "source_types": json.loads(t.source_types) if t.source_types else [],
        "source_filter": t.source_filter, "generation_count": t.generation_count,
        "temperature": t.temperature, "top_p": t.top_p, "status": t.status,
        "enabled": bool(t.enabled), "version": t.version,
        "total_generated": t.total_generated, "total_reviewed": t.total_reviewed,
        "total_approved": t.total_approved, "total_rejected": t.total_rejected,
        "created_at": t.created_at, "started_at": t.started_at or "",
        "completed_at": t.completed_at or "", "error_message": t.error_message or "",
    }, message="更新成功")


@router.post("/self-learn/tasks", response_model=ApiResponse)
async def create_self_learn_task(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    source_types_raw = _get_req_field(req, "source_types", "sourceTypes", default=[])
    task = SelfLearnTask(
        name=req.get("name", "新任务"),
        model_id=_get_req_field(req, "model_id", "modelId", default=""),
        model_name=_get_req_field(req, "model_name", "modelName", default=""),
        source_types=json.dumps(source_types_raw, ensure_ascii=False),
        source_filter=_get_req_field(req, "source_filter", "sourceFilter", default=""),
        generation_count=_get_req_field(req, "generation_count", "generationCount", default=10),
        temperature=_get_req_field(req, "temperature", default=0.7),
        top_p=_get_req_field(req, "top_p", "topP", default=0.9),
        status="idle", enabled=1 if _get_req_field(req, "enabled", default=True) else 0,
        version=_get_req_field(req, "version", default="1.0.0"), created_at=now_str(),
    )
    db.add(task)
    # 记录操作日志
    db.add(OperationLog(
        operator_id=str(_admin.id), operator_name=_admin.nickname or _admin.username,
        action="创建学习任务", target="自我学习",
        detail=f"创建学习任务: {task.name}, 模型: {task.model_name or '未设置'}, 类型: {json.dumps(source_types_raw, ensure_ascii=False)}, 生成数: {task.generation_count}",
        ip="", created_at=now_str(),
    ))
    await db.commit()
    await db.refresh(task)
    return ApiResponse(data={
        "id": task.id, "name": task.name, "model_id": task.model_id,
        "model_name": task.model_name,
        "source_types": json.loads(task.source_types) if task.source_types else [],
        "source_filter": task.source_filter,
        "generation_count": task.generation_count,
        "temperature": task.temperature, "top_p": task.top_p,
        "status": task.status, "enabled": bool(task.enabled),
        "version": task.version,
        "total_generated": task.total_generated,
        "total_reviewed": task.total_reviewed,
        "total_approved": task.total_approved,
        "total_rejected": task.total_rejected,
        "created_at": task.created_at,
        "started_at": task.started_at or "",
        "completed_at": task.completed_at or "",
    }, message="创建成功")


@router.post("/self-learn/tasks/{task_id}/start", response_model=ApiResponse)
async def start_self_learn_task(task_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    if t.status == "running":
        raise HTTPException(status_code=400, detail="任务已在运行中")
    # 自动启用（支持从 completed/paused/idle 重新启动）
    was_disabled = t.enabled != 1
    was_restarted = t.status in ("completed", "paused")
    if was_disabled:
        t.enabled = 1
    t.status = "running"
    t.started_at = now_str()
    t.error_message = ""
    # 记录操作日志
    action_label = "重新启动学习任务" if was_restarted else "启动学习任务"
    db.add(OperationLog(
        operator_id=str(_admin.id), operator_name=_admin.nickname or _admin.username,
        action=action_label, target="自我学习",
        detail=f"{action_label}: {t.name}, 模型: {t.model_name}, 计划生成: {t.generation_count} 条",
        ip="", created_at=now_str(),
    ))
    await db.commit()

    # 后台启动 AI 生成流程
    from services.self_learn_service import run_self_learn_task
    asyncio.create_task(run_self_learn_task(task_id))

    msg = "任务已重新启动" if was_restarted else "任务已启动"
    return ApiResponse(data={
        "id": t.id, "name": t.name, "model_id": t.model_id, "model_name": t.model_name,
        "source_types": json.loads(t.source_types) if t.source_types else [],
        "source_filter": t.source_filter, "generation_count": t.generation_count,
        "temperature": t.temperature, "top_p": t.top_p, "status": t.status,
        "enabled": bool(t.enabled), "version": t.version,
        "total_generated": t.total_generated, "total_reviewed": t.total_reviewed,
        "total_approved": t.total_approved, "total_rejected": t.total_rejected,
        "created_at": t.created_at, "started_at": t.started_at or "",
        "completed_at": t.completed_at or "", "error_message": t.error_message or "",
    }, message=msg)


@router.post("/self-learn/tasks/{task_id}/stop", response_model=ApiResponse)
async def stop_self_learn_task(task_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    if t.status != "running":
        raise HTTPException(status_code=400, detail="任务不在运行中")
    t.status = "paused"
    db.add(OperationLog(
        operator_id=str(_admin.id), operator_name=_admin.nickname or _admin.username,
        action="暂停学习任务", target="自我学习",
        detail=f"暂停学习任务: {t.name}, 已生成: {t.total_generated} 条",
        ip="", created_at=now_str(),
    ))
    await db.commit()
    return ApiResponse(data={
        "id": t.id, "name": t.name, "model_id": t.model_id, "model_name": t.model_name,
        "source_types": json.loads(t.source_types) if t.source_types else [],
        "source_filter": t.source_filter, "generation_count": t.generation_count,
        "temperature": t.temperature, "top_p": t.top_p, "status": t.status,
        "enabled": bool(t.enabled), "version": t.version,
        "total_generated": t.total_generated, "total_reviewed": t.total_reviewed,
        "total_approved": t.total_approved, "total_rejected": t.total_rejected,
        "created_at": t.created_at, "started_at": t.started_at or "",
        "completed_at": t.completed_at or "", "error_message": t.error_message or "",
    }, message="任务已停止")


@router.delete("/self-learn/tasks/{task_id}", response_model=ApiResponse)
async def delete_self_learn_task(task_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """删除学习任务（同时删除关联的审核项和素材）"""
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    # 删除关联的审核项
    await db.execute(delete(SelfLearnReview).where(SelfLearnReview.task_id == task_id))
    # 删除关联的素材（通过 source_task_id 匹配）
    await db.execute(delete(SelfLearnMaterial).where(SelfLearnMaterial.source_task_id == task_id))
    # 记录操作日志
    db.add(OperationLog(
        operator_id=str(_admin.id), operator_name=_admin.nickname or _admin.username,
        action="删除学习任务", target="自我学习",
        detail=f"删除学习任务: {t.name}, 已生成: {t.total_generated}, 已入库: {t.total_approved}",
        ip="", created_at=now_str(),
    ))
    await db.delete(t)
    await db.commit()
    return ApiResponse(message="任务及关联数据已删除")


@router.put("/self-learn/reviews/batch", response_model=ApiResponse)
async def batch_review_self_learn_items(req: BatchReviewRequest, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """批量审核：对多条审核记录批量通过/驳回。"""
    review_ids = req.review_ids
    new_status = req.status
    comment = req.review_comment

    if not review_ids or len(review_ids) == 0:
        raise HTTPException(status_code=400, detail="请提供要审核的记录 ID 列表")
    if len(review_ids) > 200:
        raise HTTPException(status_code=400, detail="单次最多批量处理 200 条")
    if new_status not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="批量审核状态必须为 approved 或 rejected")

    # 查询所有待审核项
    result = await db.execute(
        select(SelfLearnReview).where(
            SelfLearnReview.id.in_(review_ids),
            SelfLearnReview.status == "pending",
        )
    )
    pending_reviews = result.scalars().all()

    if not pending_reviews:
        raise HTTPException(status_code=400, detail="所选记录中无待审核项（可能已全部处理过）")

    processed: list[dict] = []
    failed: list[dict] = []
    pending_ids = {r.id for r in pending_reviews}
    skipped_ids = [rid for rid in review_ids if rid not in pending_ids]

    for r in pending_reviews:
        try:
            item_result = await _process_single_review(r, new_status, comment, _admin, db)
            await db.commit()  # 每条审核独立提交
            processed.append(item_result)
        except Exception as e:
            logging.getLogger(__name__).warning(f"批量审核单条失败 id={r.id}, status={new_status}: {e}")
            await db.rollback()  # 只回滚当前这条，不影响已提交的
            failed.append({"id": r.id, "error": str(e)})

    # 注意：成功的已在循环中逐条 commit，最后一条失败时不需要额外 commit

    status_label = {"approved": "通过", "rejected": "驳回"}.get(new_status, new_status)
    success_count = len(processed)
    skip_count = len(skipped_ids)
    fail_count = len(failed)

    msg_parts = [f"批量审核{status_label}完成：{success_count} 条生效"]
    if skip_count > 0:
        msg_parts.append(f"{skip_count} 条跳过（已处理过）")
    if fail_count > 0:
        msg_parts.append(f"{fail_count} 条失败")

    return ApiResponse(data={
        "success_count": success_count,
        "skip_count": skip_count,
        "fail_count": fail_count,
        "items": processed,
        "failed_items": failed,
    }, message="，".join(msg_parts))


@router.put("/self-learn/reviews/{review_id}", response_model=ApiResponse)
async def review_self_learn_item(review_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnReview).where(SelfLearnReview.id == review_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    new_status = req.get("status", "")
    if new_status not in ("approved", "rejected", "modified"):
        raise HTTPException(status_code=400, detail="审核状态必须为 approved/rejected/modified")
    if r.status != "pending":
        raise HTTPException(status_code=400, detail="该审核项已处理过，不能重复审核")
    comment = req.get("review_comment", "")
    result_data = await _process_single_review(r, new_status, comment, _admin, db)
    await db.commit()
    return ApiResponse(data=result_data, message="审核完成")


async def _merge_material_to_target(generated_data: dict, generated_type: str, merged_by: str, db: AsyncSession) -> str | None:
    """将审核通过的素材合并到实际业务表中。
    返回目标表名（如 'fraud_cases'），失败返回 None。"""
    try:
        if generated_type == "fraud_case":
            fraud_type_id = str(generated_data.get("fraud_type_id", ""))
            target = FraudCase(
                title=str(generated_data.get("title", "AI生成案例"))[:200],
                summary=str(generated_data.get("summary", ""))[:65535],
                loss=str(generated_data.get("loss", ""))[:100],
                fraud_type_id=fraud_type_id,
                created_at=now_str(),
            )
            db.add(target)
            logging.getLogger(__name__).info(f"素材合并到 fraud_cases: title={target.title[:30]}, merged_by={merged_by}")
            return "fraud_cases"

        elif generated_type == "script":
            script_text = str(generated_data.get("script", generated_data.get("content", json.dumps(generated_data, ensure_ascii=False))))
            target = KnowledgeArticle(
                title=str(generated_data.get("title", "AI生成反诈话术"))[:200],
                content=script_text[:65535],
                category="tips",
                status="active",
                created_at=now_str(),
                updated_at=now_str(),
            )
            db.add(target)
            logging.getLogger(__name__).info(f"素材合并到 knowledge_articles(话术): title={target.title[:30]}, merged_by={merged_by}")
            return "knowledge_articles"

        elif generated_type == "risk_rule":
            target = RiskRule(
                name=str(generated_data.get("name", "AI生成规则"))[:100],
                pattern=str(generated_data.get("pattern", ""))[:65535],
                level=str(generated_data.get("level", generated_data.get("risk_level", "medium")))[:20],
                fraud_type=str(generated_data.get("fraud_type", ""))[:100],
                intent_type=str(generated_data.get("intent_type", "pattern"))[:20],
                message=str(generated_data.get("message", ""))[:65535],
                status="active",
                hit_count=0,
                precision=0,
                created_at=now_str(),
            )
            db.add(target)
            logging.getLogger(__name__).info(f"素材合并到 risk_rules: name={target.name[:30]}, merged_by={merged_by}")
            return "risk_rules"

        elif generated_type == "knowledge":
            target = KnowledgeArticle(
                title=str(generated_data.get("title", "AI生成知识"))[:200],
                content=str(generated_data.get("content", json.dumps(generated_data, ensure_ascii=False)))[:65535],
                category=str(generated_data.get("category", "tips"))[:50],
                fraud_type_id=str(generated_data.get("fraud_type_id", "")),
                status="active",
                created_at=now_str(),
                updated_at=now_str(),
            )
            db.add(target)
            logging.getLogger(__name__).info(f"素材合并到 knowledge_articles(知识): title={target.title[:30]}, merged_by={merged_by}")
            return "knowledge_articles"

    except Exception as exc:
        logging.getLogger(__name__).warning(f"素材合并失败 type={generated_type}: {exc}")
        return None


async def _process_single_review(r: SelfLearnReview, new_status: str, comment: str, admin: User, db: AsyncSession) -> dict:
    """处理单个审核项（共用逻辑）：更新状态、计算、创建素材、记录日志。
    调用方负责 commit。返回处理结果 dict。"""
    r.status = new_status
    r.review_comment = comment
    r.reviewed_at = now_str()
    r.reviewed_by = str(admin.id)

    merge_result: str | None = None

    # 更新任务计数
    task_result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == r.task_id))
    task = task_result.scalar_one_or_none()
    if task:
        task.total_reviewed += 1
        if new_status == "approved":
            task.total_approved += 1
            data_str = (r.generated_data or "") if isinstance(r.generated_data, str) else str(r.generated_data or "")
            fingerprint = hashlib.md5(data_str.encode()).hexdigest()[:12] if data_str else ""
            logging.getLogger(__name__).info(f"审核通过创建素材: review_id={r.id}, type={r.generated_type}, task={r.task_name}")
            material = SelfLearnMaterial(
                review_item_id=r.id, version=r.version, type=r.generated_type,
                content=data_str or "{}",
                source_task_id=r.task_id, source_task_name=r.task_name,
                source_version=r.version,
                merged_to={"fraud_case": "fraud_case_library", "script": "knowledge_base",
                           "risk_rule": "risk_rule_engine", "knowledge": "knowledge_base"}.get(r.generated_type, "knowledge_base"),
                merged_at=now_str(), merged_by=admin.nickname or admin.username,
                is_active=1, fingerprint=fingerprint,
            )
            db.add(material)

            # 同时合并到实际业务表
            try:
                generated = json.loads(data_str) if data_str else {}
            except json.JSONDecodeError:
                generated = {"raw_content": data_str, "type": r.generated_type}
            merge_result = await _merge_material_to_target(
                generated, r.generated_type,
                admin.nickname or admin.username, db,
            )
        elif new_status == "rejected":
            task.total_rejected += 1

    # 记录操作日志
    status_label = {"approved": "通过", "rejected": "驳回", "modified": "修改"}.get(new_status, new_status)
    log_detail = f"审核{status_label} {r.generated_type} 类生成内容: {r.task_name}, AI评分: {r.ai_score}"
    if merge_result:
        log_detail += f", 已合并至 {merge_result}"
    db.add(OperationLog(
        operator_id=str(admin.id), operator_name=admin.nickname or admin.username,
        action=f"审核{status_label}", target="自我学习",
        detail=log_detail,
        ip="", created_at=now_str(),
    ))

    result_dict = {"id": r.id, "status": new_status, "reviewed_by": admin.nickname or admin.username, "reviewed_at": r.reviewed_at}
    if merge_result:
        result_dict["merged_to"] = merge_result
    return result_dict


@router.post("/self-learn/materials/{material_id}/rollback", response_model=ApiResponse)
async def rollback_material(material_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnMaterial).where(SelfLearnMaterial.id == material_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="未找到")
    rollback_to = req.get("rollback_to", "")
    m.is_active = 0
    m.rollback_version = rollback_to
    await db.commit()
    return ApiResponse(message="已回滚")


# ==================== Activities CRUD ====================
@router.get("/activities/{activity_id}", response_model=ApiResponse)
async def get_activity(activity_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Activity).where(Activity.id == activity_id))
    a = result.scalar_one_or_none()
    if not a:
        raise HTTPException(status_code=404, detail="未找到")
    return ApiResponse(data={"id": a.id, "name": a.name, "type": a.type, "status": a.status,
                              "description": a.description, "cover_color": a.cover_color,
                              "start_time": a.start_time, "end_time": a.end_time,
                              "reward_points": a.reward_points, "max_participants": a.max_participants,
                              "current_participants": a.current_participants,
                              "rules": json.loads(a.rules) if a.rules else [],
                              "target_audience": a.target_audience, "created_by": a.created_by,
                              "featured": bool(a.featured), "created_at": a.created_at, "updated_at": a.updated_at})


@router.post("/activities", response_model=ApiResponse)
async def create_activity(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    activity = Activity(
        name=req.get("name", ""), type=req.get("type", "online"),
        status=req.get("status", "draft"), description=req.get("description", ""),
        cover_color=req.get("cover_color", "#4F6EF7"),
        start_time=req.get("start_time", ""), end_time=req.get("end_time", ""),
        reward_points=req.get("reward_points", 0), max_participants=req.get("max_participants", 100),
        current_participants=0, rules=json.dumps(req.get("rules", []), ensure_ascii=False),
        target_audience=req.get("target_audience", "all"),
        created_by=str(_admin.id), featured=1 if req.get("featured", False) else 0,
        created_at=now_str(), updated_at=now_str(),
    )
    db.add(activity)
    await db.commit()
    await db.refresh(activity)
    return ApiResponse(data={"id": activity.id}, message="创建成功")


@router.put("/activities/{activity_id}", response_model=ApiResponse)
async def update_activity(activity_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Activity).where(Activity.id == activity_id))
    a = result.scalar_one_or_none()
    if not a:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["name", "type", "status", "description", "cover_color",
                  "start_time", "end_time", "reward_points", "max_participants",
                  "target_audience"]:
        if field in req:
            setattr(a, field, req[field])
    if "featured" in req:
        a.featured = 1 if req["featured"] else 0
    if "rules" in req:
        a.rules = json.dumps(req["rules"], ensure_ascii=False)
    a.updated_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


@router.delete("/activities/{activity_id}", response_model=ApiResponse)
async def delete_activity(activity_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(Activity).where(Activity.id == activity_id))
    await db.commit()
    return ApiResponse(message="已删除")


# ==================== Users Detail ====================
@router.get("/users/{user_id}", response_model=ApiResponse)
async def get_admin_user_detail(user_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.id == user_id))
    u = result.scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="未找到")
    return ApiResponse(data={"id": u.id, "username": u.username, "nickname": u.nickname,
                              "avatar": u.avatar, "role": u.role, "status": u.status,
                              "points": u.points, "level": u.level, "phone": u.phone, "email": u.email,
                              "has_password": bool(u.password_hash),
                              "created_at": u.created_at, "last_login_at": u.last_login_at})


# ==================== Prizes (积分商城奖品管理) ====================

@router.get("/prizes", response_model=ApiResponse)
async def get_prizes(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), category: str = Query(""), status: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(Prize)
    if keyword:
        query = query.where(Prize.name.contains(keyword))
    if category:
        query = query.where(Prize.category == category)
    if status:
        query = query.where(Prize.status == status)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(Prize.sort_order.asc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": p.id, "name": p.name, "description": p.description, "emoji": p.emoji,
              "image": p.image, "points_required": p.points_required, "stock": p.stock,
              "exchanged_count": p.exchanged_count, "category": p.category, "status": p.status,
              "sort_order": p.sort_order, "created_at": p.created_at, "updated_at": p.updated_at}
             for p in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.post("/prizes", response_model=ApiResponse)
async def create_prize(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """创建奖品"""
    prize = Prize(
        name=req.get("name", ""),
        description=req.get("description", ""),
        emoji=req.get("emoji", "🎁"),
        image=req.get("image", ""),
        points_required=req.get("points_required", 100),
        stock=req.get("stock", 0),
        category=req.get("category", "other"),
        status=req.get("status", "active"),
        sort_order=req.get("sort_order", 0),
        created_at=now_str(),
        updated_at=now_str(),
    )
    db.add(prize)
    await db.commit()
    await db.refresh(prize)
    return ApiResponse(data={"id": prize.id}, message="创建成功")


@router.put("/prizes/{prize_id}", response_model=ApiResponse)
async def update_prize(prize_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """更新奖品"""
    result = await db.execute(select(Prize).where(Prize.id == prize_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["name", "description", "emoji", "image", "points_required",
                  "stock", "category", "status", "sort_order"]:
        if field in req:
            setattr(p, field, req[field])
    p.updated_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


@router.delete("/prizes/{prize_id}", response_model=ApiResponse)
async def delete_prize(prize_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """删除奖品"""
    await db.execute(delete(Prize).where(Prize.id == prize_id))
    await db.commit()
    return ApiResponse(message="已删除")


# ==================== Exchange Records (兑换记录管理) ====================

@router.get("/exchange-records", response_model=ApiResponse)
async def get_exchange_records(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=10000),
    keyword: str = Query(""), status: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(ExchangeRecord)
    if keyword:
        query = query.where(ExchangeRecord.prize_name.contains(keyword))
    if status:
        query = query.where(ExchangeRecord.status == status)
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(ExchangeRecord.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = []
    for r in result.scalars():
        user = (await db.execute(select(User).where(User.id == r.user_id))).scalar_one_or_none()
        items.append({"id": r.id, "user_id": r.user_id,
                      "username": user.nickname or user.username if user else "",
                      "prize_id": r.prize_id, "prize_name": r.prize_name, "prize_emoji": r.prize_emoji,
                      "points_spent": r.points_spent, "status": r.status,
                      "created_at": r.created_at, "processed_at": r.processed_at or ""})
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.put("/exchange-records/{record_id}", response_model=ApiResponse)
async def update_exchange_record(record_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    """更新兑换记录状态"""
    result = await db.execute(select(ExchangeRecord).where(ExchangeRecord.id == record_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    if "status" in req:
        r.status = req["status"]
    r.processed_at = now_str()
    await db.commit()
    return ApiResponse(message="更新成功")


# ==================== AI 引擎实时状态 ====================

@router.get("/ai-engine-status", response_model=ApiResponse)
async def get_ai_engine_status(
    _admin: User = Depends(_require_admin),
    db: AsyncSession = Depends(get_db)
):
    """返回 AI 反诈引擎实时状态（首页概览 + 侧边栏小卡片）"""
    today_str = _date_prefix(datetime.now(timezone.utc))

    # ---- AI 模型在线状态 ----
    connected_count = (await db.execute(
        select(func.count()).select_from(ModelConfig).where(ModelConfig.status == "connected")
    )).scalar()
    total_models = (await db.execute(
        select(func.count()).select_from(ModelConfig)
    )).scalar()
    is_online = connected_count > 0

    # ---- 今日 API 请求 & Token 用量 ----
    today_api_requests = await _count_like(db, ModelCallLog, ModelCallLog.created_at, today_str)

    today_token_used_result = await db.execute(
        select(func.sum(ModelCallLog.tokens_used))
        .where(ModelCallLog.created_at.like(f"{today_str}%"))
    )
    today_token_used = today_token_used_result.scalar() or 0

    # 月度 token 上限（可从系统设置读取，默认 100 万）
    token_limit_setting = await db.execute(
        select(SystemSetting).where(SystemSetting.key == "ai_token_monthly_limit")
    )
    token_limit_row = token_limit_setting.scalar_one_or_none()
    token_limit = int(token_limit_row.value) if token_limit_row else 1_000_000

    # 本月 token 用量
    month_prefix = datetime.now(timezone.utc).strftime("%Y-%m")
    month_token_used_result = await db.execute(
        select(func.sum(ModelCallLog.tokens_used))
        .where(ModelCallLog.created_at.like(f"{month_prefix}%"))
    )
    month_token_used = month_token_used_result.scalar() or 0
    token_usage_percent = round(min(month_token_used / token_limit * 100, 100), 1)

    # ---- 平均响应延迟 (ms) ----
    today_avg_result = await db.execute(
        select(func.avg(ModelCallLog.response_time))
        .where(ModelCallLog.created_at.like(f"{today_str}%"))
    )
    avg_response_time = round((today_avg_result.scalar() or 0), 0)

    # ---- 活跃对话数 ----
    active_conversations = (await db.execute(
        select(func.count()).select_from(ChatSession)
        .where(ChatSession.ended_at == "")
    )).scalar()

    # ---- 成功率 ----
    today_total_calls = await _count_like(db, ModelCallLog, ModelCallLog.created_at, today_str)
    today_success_calls = (await db.execute(
        select(func.count()).select_from(ModelCallLog)
        .where(ModelCallLog.created_at.like(f"{today_str}%"), ModelCallLog.success == 1)
    )).scalar()
    success_rate = round((today_success_calls / today_total_calls * 100), 1) if today_total_calls > 0 else 100.0

    # ---- 规则引擎数 ----
    rule_engine_count = (await db.execute(
        select(func.count()).select_from(RiskRule).where(RiskRule.status == "active")
    )).scalar()

    # ---- 知识库文档更新状态 ----
    latest_article_result = await db.execute(
        select(KnowledgeArticle.updated_at)
        .where(KnowledgeArticle.status == "published")
        .order_by(KnowledgeArticle.updated_at.desc())
        .limit(1)
    )
    latest_article_date = latest_article_result.scalar_one_or_none()
    knowledge_update_date = latest_article_date or "暂无数据"

    # ---- 系统整体状态 ----
    if connected_count == total_models and total_models > 0:
        system_status = "online"
    elif connected_count > 0:
        system_status = "degraded"
    else:
        system_status = "offline"

    # ---- AI 引擎负载 (%): 活跃对话占比 ----
    engine_load_percent = round(min(
        (active_conversations / max(total_models * 50, 1)) * 100, 100
    ), 1)

    # ---- 活跃用户数 ----
    active_users = await _count_like(db, User, User.last_login_at, today_str)

    return ApiResponse(data={
        "is_online": is_online,
        "version": "v1.0.0",
        "avg_response_time": int(avg_response_time),
        "active_conversations": active_conversations,
        "token_usage_today": today_token_used,
        "token_usage_month": month_token_used,
        "token_limit": token_limit,
        "token_usage_percent": token_usage_percent,
        "success_rate": success_rate,
        "rule_engine_count": rule_engine_count,
        "knowledge_update_date": knowledge_update_date,
        "today_api_requests": today_api_requests,
        "system_status": system_status,
        "engine_load_percent": engine_load_percent,
        "active_users": active_users,
    })
