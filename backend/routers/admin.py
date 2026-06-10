"""管理后台所有 API 路由"""
import json
from datetime import datetime, timezone
from math import ceil
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update, delete, desc
from jose import jwt, JWTError
from database import get_db
from models.user import User, Badge, UserBadge, PointsRecord
from models.knowledge import FraudType, FraudCase, Scenario, ScenarioStep, ScenarioChoice, RiskRule
from models.interaction import ChatSession, ChatMessage, RiskDetection, Report, Blacklist
from models.management import OperationLog, SystemSetting, DictItem, Activity
from models.ai import ModelConfig, PromptTemplate, ModelCallLog, SentimentRecord, SelfLearnTask, SelfLearnReview, SelfLearnMaterial
from schemas import ApiResponse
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
@router.get("/dashboard", response_model=ApiResponse)
async def get_dashboard(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    # 用户统计
    total_users = (await db.execute(select(func.count()).select_from(User))).scalar()
    active_today = total_users  # simplified

    # 风险检测统计
    risk_blocked = (await db.execute(
        select(func.count()).select_from(RiskDetection).where(RiskDetection.risk_level.in_(["high", "critical"]))
    )).scalar()

    # 举报统计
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

    # 积分统计
    points_issued = (await db.execute(select(func.sum(User.points)).select_from(User))).scalar() or 0

    # 欺诈类型分布
    fraud_result = await db.execute(select(FraudType).where(FraudType.status == "active"))
    fraud_distribution = [
        {"name": ft.short_name, "value": ft.case_count or 0, "color": ft.color}
        for ft in fraud_result.scalars()
    ]

    # 风险等级分布
    risk_counts = {"high": 0, "medium": 0, "low": 0}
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

    # 最近高风险事件
    recent_result = await db.execute(
        select(RiskDetection).where(RiskDetection.risk_level.in_(["high", "critical"]))
        .order_by(RiskDetection.detected_at.desc()).limit(5)
    )
    recent_events = [{"id": r.id, "user": "", "type": r.fraud_type_name, "risk_level": r.risk_level,
                      "content": r.content[:50], "time": r.detected_at, "status": "已处理"}
                     for r in recent_result.scalars()]

    # 最近举报
    rpt_result = await db.execute(
        select(Report).order_by(Report.created_at.desc()).limit(5)
    )
    recent_reports = [{"id": r.id, "content": r.content[:30], "time": r.created_at,
                       "status": r.status, "type": r.type} for r in rpt_result.scalars()]

    return ApiResponse(data={
        "user_count": total_users, "user_count_change": 0,
        "active_today": active_today, "active_today_change": 0,
        "risk_blocked": risk_blocked, "risk_blocked_change": 0,
        "report_count": report_count, "report_count_change": 0,
        "points_issued": points_issued, "points_issued_change": 0,
        "high_risk_events": risk_blocked, "high_risk_events_change": 0,
        "trends": [],
        "fraud_type_distribution": fraud_distribution,
        "risk_level_distribution": risk_distribution,
        "recent_events": recent_events,
        "report_stats": {"pending": pending_reports, "processing": processing_reports, "resolved": resolved_reports},
        "recent_reports": recent_reports,
    })


# ==================== Users ====================
@router.get("/users", response_model=ApiResponse)
async def get_users(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
              "fraud_type": r.fraud_type, "intent_type": r.intent_type, "status": r.status,
              "hit_count": r.hit_count, "precision": r.precision, "created_at": r.created_at}
             for r in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Risk Detections ====================
@router.get("/risk-detections", response_model=ApiResponse)
async def get_risk_detections(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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


@router.delete("/blacklists/{bl_id}", response_model=ApiResponse)
async def delete_blacklist(bl_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(Blacklist).where(Blacklist.id == bl_id))
    await db.commit()
    return ApiResponse(message="已删除")


# ==================== Chat Sessions ====================
@router.get("/chat-sessions", response_model=ApiResponse)
async def get_chat_sessions_admin(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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


# ==================== Points Records ====================
@router.get("/points", response_model=ApiResponse)
async def get_points_records_admin(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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


# ==================== Operation Logs ====================
@router.get("/logs", response_model=ApiResponse)
async def get_logs(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
    keyword: str = Query(""),
    db: AsyncSession = Depends(get_db)
):
    query = select(OperationLog)
    if keyword:
        query = query.where(OperationLog.action.contains(keyword) | OperationLog.target.contains(keyword))
    total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar()
    result = await db.execute(
        query.order_by(OperationLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": l.id, "operator_id": l.operator_id, "operator_name": l.operator_name,
              "action": l.action, "target": l.target, "detail": l.detail,
              "ip": l.ip, "created_at": l.created_at} for l in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    total = (await db.execute(select(func.count()).select_from(ModelCallLog))).scalar()
    result = await db.execute(
        select(ModelCallLog).order_by(ModelCallLog.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": l.id, "model_id": l.model_id, "model_name": l.model_name,
              "prompt_template_id": l.prompt_template_id, "scenario": l.scenario,
              "input_preview": l.input_preview, "output_preview": l.output_preview,
              "tokens_used": l.tokens_used, "response_time": l.response_time,
              "success": bool(l.success), "error_message": l.error_message or "",
              "created_at": l.created_at} for l in result.scalars()]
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


# ==================== Sentiment ====================
@router.get("/sentiment", response_model=ApiResponse)
async def get_sentiment_stats(_admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    total = (await db.execute(select(func.count()).select_from(SentimentRecord))).scalar()
    # 分布
    dist_result = await db.execute(
        select(SentimentRecord.label, func.count()).group_by(SentimentRecord.label)
    )
    colors = {"positive": "#10b981", "negative": "#ef4444", "anxious": "#f59e0b",
              "angry": "#dc2626", "confused": "#8b5cf6", "neutral": "#6b7280"}
    labels_cn = {"positive": "积极", "negative": "消极", "anxious": "焦虑",
                 "angry": "愤怒", "confused": "困惑", "neutral": "中性"}
    distribution = [{"label": labels_cn.get(label, label), "value": count,
                     "color": colors.get(label, "#6b7280")}
                    for label, count in dist_result]

    recent = await db.execute(
        select(SentimentRecord).order_by(SentimentRecord.created_at.desc()).limit(10)
    )
    records = [{"id": s.id, "user_id": s.user_id, "username": s.username, "session_id": s.session_id,
                "label": s.label, "confidence": s.confidence,
                "keywords": json.loads(s.keywords) if s.keywords else [],
                "text_preview": s.text_preview, "risk_level": s.risk_level, "created_at": s.created_at}
               for s in recent.scalars()]

    return ApiResponse(data={
        "total": total, "today_total": len(records),
        "distribution": distribution, "trends": [],
        "high_risk_count": 0, "recent_records": records,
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
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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
              "source_names": json.loads(r.source_names) if r.source_names else []}
             for r in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


@router.get("/self-learn/materials", response_model=ApiResponse)
async def get_self_learn_materials(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    total = (await db.execute(select(func.count()).select_from(SelfLearnMaterial))).scalar()
    result = await db.execute(
        select(SelfLearnMaterial).order_by(SelfLearnMaterial.merged_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    items = [{"id": m.id, "review_item_id": m.review_item_id, "version": m.version, "type": m.type,
              "source_task_name": m.source_task_name, "merged_to": m.merged_to,
              "merged_at": m.merged_at, "merged_by": m.merged_by,
              "is_active": bool(m.is_active), "rollback_version": m.rollback_version or "",
              "fingerprint": m.fingerprint} for m in result.scalars()]
    return ApiResponse(data=paginate(items, page, page_size, total))


# ==================== Activities ====================
@router.get("/activities", response_model=ApiResponse)
async def get_activities(
    _admin: User = Depends(_require_admin),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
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


# ==================== Risk Rules Update ====================
@router.put("/risk-rules/{rule_id}", response_model=ApiResponse)
async def update_risk_rule(rule_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(RiskRule).where(RiskRule.id == rule_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["name", "pattern", "level", "fraud_type", "intent_type", "status", "precision"]:
        if field in req:
            setattr(r, field, req[field])
    await db.commit()
    return ApiResponse(message="更新成功")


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
    if not m.api_endpoint or not m.api_key:
        raise HTTPException(status_code=400, detail="请先配置 API Endpoint 和 API Key")

    payload = {
        "model": m.model_name or "default",
        "messages": [{"role": "user", "content": "Hi"}],
        "max_tokens": 5,
        "temperature": 0,
    }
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
    supports_vision = req.get("supports_vision", False)
    supports_audio = req.get("supports_audio", False)

    if not api_endpoint:
        raise HTTPException(status_code=400, detail="请填写 API Endpoint")
    if not api_key:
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


@router.put("/self-learn/tasks/{task_id}", response_model=ApiResponse)
async def update_self_learn_task(task_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    for field in ["name", "model_id", "model_name", "source_filter", "generation_count",
                  "temperature", "top_p", "status", "enabled", "version"]:
        if field in req:
            setattr(t, field, req[field])
    if "source_types" in req:
        t.source_types = json.dumps(req["source_types"], ensure_ascii=False)
    await db.commit()
    return ApiResponse(message="更新成功")


@router.post("/self-learn/tasks", response_model=ApiResponse)
async def create_self_learn_task(req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    task = SelfLearnTask(
        name=req.get("name", "新任务"), model_id=req.get("model_id", ""),
        model_name=req.get("model_name", ""),
        source_types=json.dumps(req.get("source_types", []), ensure_ascii=False),
        source_filter=req.get("source_filter", ""),
        generation_count=req.get("generation_count", 10),
        temperature=req.get("temperature", 0.7), top_p=req.get("top_p", 0.9),
        status="idle", enabled=1 if req.get("enabled", True) else 0,
        version="1.0.0", created_at=now_str(),
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)
    return ApiResponse(data={"id": task.id}, message="创建成功")


@router.post("/self-learn/tasks/{task_id}/start", response_model=ApiResponse)
async def start_self_learn_task(task_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    t.status = "running"
    t.started_at = now_str()
    await db.commit()
    return ApiResponse(message="任务已启动")


@router.post("/self-learn/tasks/{task_id}/stop", response_model=ApiResponse)
async def stop_self_learn_task(task_id: str, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
    t = result.scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="未找到")
    t.status = "paused"
    await db.commit()
    return ApiResponse(message="任务已停止")


@router.put("/self-learn/reviews/{review_id}", response_model=ApiResponse)
async def review_self_learn_item(review_id: str, req: dict, _admin: User = Depends(_require_admin), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SelfLearnReview).where(SelfLearnReview.id == review_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="未找到")
    if "status" in req:
        r.status = req["status"]
    if "review_comment" in req:
        r.review_comment = req["review_comment"]
    r.reviewed_at = now_str()
    r.reviewed_by = str(_admin.id)
    await db.commit()
    return ApiResponse(message="审核完成")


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
