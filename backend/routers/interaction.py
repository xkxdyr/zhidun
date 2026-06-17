"""聊天、风险检测、举报、黑名单路由 - v2（含流式传输）"""
import json
import logging
import os
import uuid as _uuid
import aiofiles
from datetime import datetime, timezone

logger = logging.getLogger(__name__)
from fastapi import APIRouter, Depends, HTTPException, Query, Header, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update
from jose import jwt, JWTError
from database import get_db, async_session
from models.user import User
from models.interaction import ChatSession, ChatMessage, RiskDetection, Report, Blacklist
from models.ai import SentimentRecord
from models.knowledge import FraudType, RiskRule, Scenario
from schemas import ApiResponse, ChatRequest, ChatResponseData, ChatUploadResponse, ReportCreate, BlacklistCreate
from services.chat_service import (
    detect_risk, detect_fraud_type, build_chat_response,
    build_ai_chat_response, stream_ai_chat_response,
    _analyze_sentiment,
)
from services.badge_service import check_and_award_badges
from config import POINTS_PER_CHAT, POINTS_PER_REPORT, SECRET_KEY, ALGORITHM, BASE_DIR
from models.notification import Notification

# 文件上传目录
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
ALLOWED_EXTENSIONS = {
    "image": {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"},
    "voice": {".mp3", ".wav", ".ogg", ".m4a", ".aac", ".amr"},
}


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

router = APIRouter(prefix="/api", tags=["interaction"])


def _format_last_message(req: ChatRequest) -> str:
    """提取适合后台列表展示的最后消息摘要"""
    msg = req.message[:200]
    if req.type == "voice":
        # 语音消息：尝试提取转录文本，否则显示简短标记
        import re as _re
        m = _re.search(r'"([^"]+)"', msg)
        if m:
            return f"🎙 {m.group(1)[:80]}"
        return "🎙 语音消息"
    if req.type == "image":
        return f"📷 {msg[:80]}" if msg.strip() else "📷 图片消息"
    return msg[:100]


@router.post("/chat/upload/{user_id}", response_model=ApiResponse)
async def chat_upload_file(
    user_id: str,
    file: UploadFile = File(...),
    type: str = Form(default="image"),
    current_user_id: str = Depends(_verify_user),
    db: AsyncSession = Depends(get_db),
):
    """聊天文件上传（图片/语音）"""
    # 验证用户存在
    user_result = await db.execute(select(User).where(User.id == current_user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    # 验证文件类型
    if type not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="不支持的文件类型，仅支持 image/voice")

    # 获取文件扩展名
    _, ext = os.path.splitext(file.filename or "unknown")
    ext = ext.lower()
    if ext not in ALLOWED_EXTENSIONS[type]:
        raise HTTPException(status_code=400, detail=f"不支持的文件格式: {ext}")

    # 确保上传目录存在
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    # 生成唯一文件名
    now_str = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    unique_name = f"{type}_{current_user_id[:8]}_{now_str}_{_uuid.uuid4().hex[:8]}{ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_name)

    # 保存文件
    try:
        content = await file.read()
        async with aiofiles.open(file_path, "wb") as f:
            await f.write(content)
    except Exception as e:
        logger.error(f"文件保存失败: {e}")
        raise HTTPException(status_code=500, detail="文件保存失败")

    # 返回可访问 URL
    url = f"/uploads/{unique_name}"

    logger.info(f"文件上传成功: user={current_user_id}, type={type}, file={unique_name}, size={len(content)}")

    return ApiResponse(data={
        "url": url,
        "filename": unique_name,
        "file_type": type,
        "size": len(content),
    })


@router.post("/chat/{user_id}", response_model=ApiResponse)
async def chat(user_id: str, req: ChatRequest, current_user_id: str = Depends(_verify_user), db: AsyncSession = Depends(get_db)):
    """处理聊天消息 — 以 Token 中的用户为准，URL 参数仅兼容前端路由"""
    # Token 是身份的唯一权威来源，忽略 URL 中的 user_id
    user_result = await db.execute(select(User).where(User.id == current_user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    # 获取或创建会话
    session = None
    if req.session_id:
        sess_result = await db.execute(
            select(ChatSession).where(ChatSession.id == req.session_id)
        )
        session = sess_result.scalar_one_or_none()

    # 关闭该用户除当前会话外的所有旧活跃会话
    close_condition = [ChatSession.user_id == current_user_id, ChatSession.status == "active"]
    if session:
        close_condition.append(ChatSession.id != session.id)
    await db.execute(
        update(ChatSession)
        .where(*close_condition)
        .values(status="ended", ended_at=now_str)
    )

    if not session:
        session = ChatSession(
            user_id=current_user_id, started_at=now_str, risk_level="none",
            message_count=0, last_message="", status="active"
        )
        db.add(session)
        await db.flush()

    # 保存用户消息
    user_msg = ChatMessage(
        session_id=session.id, role="user", type=req.type,
        text=req.message, image_url=req.image_url, voice_url=req.voice_url,
        voice_duration=req.voice_duration, created_at=now_str,
    )
    db.add(user_msg)
    await db.flush()  # 确保消息持久化，后续历史查询能包含本条

    # 获取风险规则和欺诈类型
    rules_result = await db.execute(select(RiskRule).where(RiskRule.status == "active"))
    rules = rules_result.scalars().all()

    fraud_result = await db.execute(select(FraudType).where(FraudType.status == "active"))
    fraud_types = fraud_result.scalars().all()

    # 检测风险
    risk = detect_risk(req.message, rules)
    fraud_type = detect_fraud_type(req.message, fraud_types)

    # 构建响应：AI 增强 或 规则引擎
    if req.use_ai:
        # 加载历史消息作为 AI 上下文（增加到 40 条，支持更长对话记忆）
        hist_result = await db.execute(
            select(ChatMessage)
            .where(ChatMessage.session_id == session.id)
            .order_by(ChatMessage.created_at.desc())
            .limit(40)
        )
        history = []
        for m in reversed(hist_result.scalars().all()):
            # 为图片/语音消息添加类型标记，让 AI 理解历史消息的性质
            text = m.text or ""
            if m.type == "image":
                text = f"[用户发送了一张图片，说明：{text}]" if text else "[用户发送了一张图片]"
            elif m.type == "voice":
                text = f"[用户发送了语音消息：{text}]" if text else "[用户发送了语音消息]"
            history.append({"role": m.role, "text": text})
        # 去掉最后一条用户消息（当前消息会在 build_ai_chat_response 中显式添加，避免重复）
        if history and history[-1]["role"] == "user":
            history.pop()
        logger.info(f"非流式: 会话 {session.id} 加载了 {len(history)} 条历史消息")
        response = await build_ai_chat_response(
            req.message, risk, fraud_type, fraud_types, history, db,
            req.image_url, req.voice_url,
        )
    else:
        response = build_chat_response(req.message, risk, fraud_type, fraud_types)

    # 保存机器人消息
    bot_msg = ChatMessage(
        session_id=session.id, role="bot", type="text",
        text=response["text"], risk_level=response["risk_level"],
        detected_fraud_type=response["detected_fraud_type"],
        created_at=response.get("created_at", now_str),
    )
    db.add(bot_msg)

    # 更新会话
    session.message_count += 2
    session.last_message = _format_last_message(req)
    if response["risk_level"] != "none":
        session.risk_level = response["risk_level"]

    # 如果检测到风险，记录风险检测
    if risk and risk["level"] in ("high", "critical", "medium"):
        detection = RiskDetection(
            user_id=current_user_id, content=req.message[:500],
            risk_level=risk["level"],
            fraud_type_id=fraud_type["id"] if fraud_type else "",
            fraud_type_name=fraud_type["name"] if fraud_type else "",
            action="warned" if risk["level"] == "medium" else "blocked",
            detail=risk.get("message", ""),
            detected_at=now_str,
        )
        db.add(detection)

    # 命中规则计数 +1
    if risk and risk.get("rule_id"):
        await db.execute(
            update(RiskRule)
            .where(RiskRule.id == risk["rule_id"])
            .values(hit_count=RiskRule.hit_count + 1)
        )

    # 更新用户统计
    user.chat_messages_count = (user.chat_messages_count or 0) + 1
    points_earned = 0
    if response["risk_level"] in ("none", "low"):
        user.points += POINTS_PER_CHAT
        points_earned = POINTS_PER_CHAT

    # 情绪分析记录
    sentiment = _analyze_sentiment(req.message)
    sentiment_record = SentimentRecord(
        id=_uuid.uuid4().hex[:12],
        user_id=current_user_id,
        username=user.nickname or user.username,
        session_id=session.id,
        label=sentiment["label"],
        confidence=sentiment["confidence"],
        keywords=json.dumps(sentiment["keywords"], ensure_ascii=False),
        text_preview=req.message[:200],
        advice=sentiment["advice"],
        risk_level=response.get("risk_level", "low"),
        created_at=now_str,
    )
    db.add(sentiment_record)

    await db.commit()

    # 检查徽章
    await db.refresh(user)
    new_badges = await check_and_award_badges(user, db)

    # 高风险时自动生成用户通知
    risk_level = response.get("risk_level", "none")
    if risk_level in ("high", "critical", "medium"):
        risk_label = "极高风险" if risk_level == "critical" else "高风险" if risk_level == "high" else "可疑"
        db.add(Notification(
            id=_uuid.uuid4().hex[:12],
            user_id=current_user_id,
            title=f"检测到{risk_label}诈骗",
            content=response["text"][:100] + "...",
            type="alert" if risk_level in ("high", "critical") else "warning",
            source="risk",
            link="/chat",
            read=0,
            created_at=now_str,
        ))
        await db.commit()

    return ApiResponse(data={
        "session_id": session.id,
        "message": {
            "id": bot_msg.id,
            "role": "bot",
            "type": "text",
            "text": response["text"],
            "risk_level": response["risk_level"],
            "detected_fraud_type": response["detected_fraud_type"],
            "show_report": response["show_report"],
            "show_emergency": response["show_emergency"],
            "quick_replies": response["quick_replies"],
            "created_at": response.get("created_at", now_str),
            "ai_enhanced": response.get("ai_enhanced", False),
            "response_time": response.get("response_time", 0),
            "sentiment": {
                "label": sentiment["label"],
                "confidence": sentiment["confidence"],
                "advice": sentiment["advice"],
            },
        },
        "points_earned": points_earned,
        "badge_unlocked": new_badges[0] if new_badges else None,
    })


@router.post("/chat/stream/{user_id}")
async def chat_stream(user_id: str, req: ChatRequest, current_user_id: str = Depends(_verify_user)):
    """流式聊天端点 — 支持 AI 增强模式的 SSE 流式传输
    db 会话在事件生成器内部管理，确保流式传输期间会话不会提前关闭。"""

    async def event_generator():
        """SSE 事件生成器 — 自行管理 db 会话生命周期"""
        async with async_session() as db:
            try:
                user_result = await db.execute(select(User).where(User.id == current_user_id))
                user = user_result.scalar_one_or_none()
                if not user:
                    yield _sse("error", {"message": "用户不存在"})
                    return

                now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

                # 获取或创建会话
                session = None
                if req.session_id:
                    sess_result = await db.execute(
                        select(ChatSession).where(ChatSession.id == req.session_id)
                    )
                    session = sess_result.scalar_one_or_none()
                    logger.info(f"流式: 查找会话 req.session_id={req.session_id}, 找到={session is not None}")

                # 关闭该用户除当前会话外的所有旧活跃会话
                close_condition = [ChatSession.user_id == current_user_id, ChatSession.status == "active"]
                if session:
                    close_condition.append(ChatSession.id != session.id)
                await db.execute(
                    update(ChatSession)
                    .where(*close_condition)
                    .values(status="ended", ended_at=now_str)
                )

                if not session:
                    session = ChatSession(
                        user_id=current_user_id, started_at=now_str, risk_level="none",
                        message_count=0, last_message="", status="active"
                    )
                    db.add(session)
                    await db.flush()
                    logger.info(f"流式: 创建新会话 id={session.id}, started_at={now_str}")

                # 保存用户消息
                user_msg = ChatMessage(
                    session_id=session.id, role="user", type=req.type,
                    text=req.message, image_url=req.image_url, voice_url=req.voice_url,
                    voice_duration=req.voice_duration, created_at=now_str,
                )
                db.add(user_msg)
                # 关键：立即提交，确保会话和用户消息在 AI 长时间流式前就持久化，
                # 避免流式过程中事务中断导致会话/用户消息丢失（孤儿消息）
                await db.commit()
                logger.info(f"流式: 已持久化会话 {session.id} + 用户消息")

                # 获取规则和诈骗类型
                rules_result = await db.execute(select(RiskRule).where(RiskRule.status == "active"))
                rules = rules_result.scalars().all()

                fraud_result = await db.execute(select(FraudType).where(FraudType.status == "active"))
                fraud_types = fraud_result.scalars().all()

                # 检测风险
                risk = detect_risk(req.message, rules)
                fraud_type = detect_fraud_type(req.message, fraud_types)

                # 加载历史消息（增加到 40 条，支持更长对话记忆）
                hist_result = await db.execute(
                    select(ChatMessage)
                    .where(ChatMessage.session_id == session.id)
                    .order_by(ChatMessage.created_at.desc())
                    .limit(40)
                )
                history = []
                for m in reversed(hist_result.scalars().all()):
                    text = m.text or ""
                    if m.type == "image":
                        text = f"[用户发送了一张图片，说明：{text}]" if text else "[用户发送了一张图片]"
                    elif m.type == "voice":
                        text = f"[用户发送了语音消息：{text}]" if text else "[用户发送了语音消息]"
                    history.append({"role": m.role, "text": text})
                # 去掉最后一条用户消息（当前消息会在 AI 调用中显式添加，避免重复）
                if history and history[-1]["role"] == "user":
                    history.pop()
                logger.info(f"流式: 会话 {session.id} 加载了 {len(history)} 条历史消息")

                # 发送会话信息
                yield _sse("session", {"session_id": session.id})

                # AI 模式：流式传输
                if req.use_ai:
                    async for event in stream_ai_chat_response(
                        req.message, risk, fraud_type, fraud_types, history, db,
                        req.image_url, req.voice_url,
                    ):
                        if event["type"] == "chunk":
                            yield _sse("chunk", {"text": event["content"]})
                        elif event["type"] == "done":
                            response = event["response"]
                            await _finalize_chat(
                                session, user, req, response, risk, fraud_type, current_user_id, now_str, db
                            )
                            yield _sse("done", {
                                "session_id": session.id,
                                "text": response["text"],
                                "risk_level": response["risk_level"],
                                "detected_fraud_type": response["detected_fraud_type"],
                                "show_report": response["show_report"],
                                "show_emergency": response["show_emergency"],
                                "quick_replies": response["quick_replies"],
                                "sentiment": response.get("sentiment"),
                                "ai_enhanced": True,
                                "response_time": response.get("response_time", 0),
                            })
                        elif event["type"] == "error":
                            if "fallback" in event:
                                fallback = event["fallback"]
                                await _finalize_chat(
                                    session, user, req, fallback, risk, fraud_type, current_user_id, now_str, db
                                )
                                yield _sse("done", {
                                    "session_id": session.id,
                                    "text": fallback["text"],
                                    "risk_level": fallback["risk_level"],
                                    "detected_fraud_type": fallback["detected_fraud_type"],
                                    "show_report": fallback["show_report"],
                                    "show_emergency": fallback["show_emergency"],
                                    "quick_replies": fallback["quick_replies"],
                                    "sentiment": fallback.get("sentiment"),
                                    "ai_enhanced": False,
                                    "response_time": 0,
                                })
                            else:
                                yield _sse("error", {"message": event.get("message", "未知错误")})
                else:
                    # 规则引擎模式：立即返回
                    response = build_chat_response(req.message, risk, fraud_type, fraud_types)
                    await _finalize_chat(
                        session, user, req, response, risk, fraud_type, current_user_id, now_str, db
                    )
                    yield _sse("done", {
                        "session_id": session.id,
                        "text": response["text"],
                        "risk_level": response["risk_level"],
                        "detected_fraud_type": response["detected_fraud_type"],
                        "show_report": response["show_report"],
                        "show_emergency": response["show_emergency"],
                        "quick_replies": response["quick_replies"],
                        "sentiment": response.get("sentiment"),
                        "ai_enhanced": False,
                        "response_time": 0,
                    })

            except Exception as e:
                logger.error(f"流式端点异常: {e}", exc_info=True)
                yield _sse("error", {"message": f"服务异常: {str(e)[:200]}"})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


def _sse(event: str, data: dict) -> str:
    """格式化为 SSE 事件"""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def _finalize_chat(
    session: ChatSession,
    user: User,
    req: ChatRequest,
    response: dict,
    risk: dict | None,
    fraud_type: dict | None,
    current_user_id: str,
    now_str: str,
    db: AsyncSession,
):
    """完成聊天后处理：保存消息、更新状态、发放积分"""
    # 保存机器人消息
    bot_msg = ChatMessage(
        session_id=session.id, role="bot", type="text",
        text=response["text"], risk_level=response["risk_level"],
        detected_fraud_type=response["detected_fraud_type"],
        created_at=response.get("created_at", now_str),
    )
    db.add(bot_msg)

    # 更新会话
    session.message_count += 2
    session.last_message = _format_last_message(req)
    if response["risk_level"] != "none":
        session.risk_level = response["risk_level"]

    # 风险检测记录
    if risk and risk["level"] in ("high", "critical", "medium"):
        detection = RiskDetection(
            user_id=current_user_id, content=req.message[:500],
            risk_level=risk["level"],
            fraud_type_id=fraud_type["id"] if fraud_type else "",
            fraud_type_name=fraud_type["name"] if fraud_type else "",
            action="warned" if risk["level"] == "medium" else "blocked",
            detail=risk.get("message", ""),
            detected_at=now_str,
        )
        db.add(detection)

    # 命中规则计数 +1（无论风险等级，只要命中规则都累加）
    if risk and risk.get("rule_id"):
        await db.execute(
            update(RiskRule)
            .where(RiskRule.id == risk["rule_id"])
            .values(hit_count=RiskRule.hit_count + 1)
        )

    # 更新用户统计
    user.chat_messages_count = (user.chat_messages_count or 0) + 1
    points_earned = 0
    if response["risk_level"] in ("none", "low"):
        user.points += POINTS_PER_CHAT
        points_earned = POINTS_PER_CHAT

    # 情绪分析记录
    sentiment = _analyze_sentiment(req.message)
    sentiment_record = SentimentRecord(
        id=_uuid.uuid4().hex[:12],
        user_id=current_user_id,
        username=user.nickname or user.username,
        session_id=session.id,
        label=sentiment["label"],
        confidence=sentiment["confidence"],
        keywords=json.dumps(sentiment["keywords"], ensure_ascii=False),
        text_preview=req.message[:200],
        advice=sentiment["advice"],
        risk_level=response.get("risk_level", "low"),
        created_at=now_str,
    )
    db.add(sentiment_record)
    # 将情绪分析结果挂到 response，供 done 事件回传给前端展示
    response["sentiment"] = {
        "label": sentiment["label"],
        "confidence": sentiment["confidence"],
        "advice": sentiment["advice"],
    }

    await db.commit()
    await db.refresh(user)

    # 徽章检查
    new_badges = await check_and_award_badges(user, db)

    # 高风险通知
    risk_level = response.get("risk_level", "none")
    if risk_level in ("high", "critical", "medium"):
        risk_label = "极高风险" if risk_level == "critical" else "高风险" if risk_level == "high" else "可疑"
        db.add(Notification(
            id=_uuid.uuid4().hex[:12],
            user_id=current_user_id,
            title=f"检测到{risk_label}诈骗",
            content=response["text"][:100] + "...",
            type="alert" if risk_level in ("high", "critical") else "warning",
            source="risk",
            link="/chat",
            read=0,
            created_at=now_str,
        ))
        await db.commit()


@router.get("/chat/{user_id}/sessions", response_model=ApiResponse)
async def get_chat_sessions(
    user_id: str,
    current_user_id: str = Depends(_verify_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    count_result = await db.execute(
        select(func.count()).select_from(ChatSession).where(ChatSession.user_id == user_id)
    )
    total = count_result.scalar()

    result = await db.execute(
        select(ChatSession)
        .where(ChatSession.user_id == user_id)
        .order_by(ChatSession.started_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    )
    sessions_raw = result.scalars().all()
    logger.info(f"会话列表: user_id={user_id}, page={page}, page_size={page_size}, total={total}, 返回={len(sessions_raw)} 条")
    for s in sessions_raw:
        logger.info(f"  会话: id={s.id}, started_at={s.started_at}, status={s.status}, msg_count={s.message_count}")
    sessions = []
    for s in sessions_raw:
        # 获取用户信息
        user_result = await db.execute(select(User).where(User.id == s.user_id))
        user = user_result.scalar_one_or_none()
        display_name = (user.nickname or user.username or f"用户{s.user_id[:8]}") if user else f"用户{s.user_id[:8]}"
        sessions.append({
            "id": s.id, "user_id": s.user_id,
            "username": display_name,
            "avatar": user.avatar if user else "",
            "started_at": s.started_at, "ended_at": s.ended_at or "",
            "risk_level": s.risk_level, "message_count": s.message_count,
            "last_message": s.last_message, "status": s.status,
        })

    return ApiResponse(data={"list": sessions, "total": total, "page": page, "page_size": page_size})


@router.get("/chat/sessions/{session_id}", response_model=ApiResponse)
async def get_chat_session_detail(session_id: str, db: AsyncSession = Depends(get_db)):
    sess_result = await db.execute(select(ChatSession).where(ChatSession.id == session_id))
    session = sess_result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="会话不存在")

    msg_result = await db.execute(
        select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.created_at)
    )
    messages = [{"id": m.id, "role": m.role, "type": m.type, "text": m.text,
                 "risk_level": m.risk_level, "detected_fraud_type": m.detected_fraud_type,
                 "image_url": m.image_url, "voice_url": m.voice_url,
                 "voice_duration": m.voice_duration, "created_at": m.created_at}
                for m in msg_result.scalars()]

    return ApiResponse(data={"session": {
        "id": session.id, "user_id": session.user_id,
        "started_at": session.started_at, "ended_at": session.ended_at or "",
        "risk_level": session.risk_level, "message_count": session.message_count,
    }, "messages": messages})


@router.post("/report/{user_id}", response_model=ApiResponse)
async def submit_report(user_id: str, req: ReportCreate, current_user_id: str = Depends(_verify_user), db: AsyncSession = Depends(get_db)):
    # 以 Token 为准
    user_result = await db.execute(select(User).where(User.id == current_user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    report = Report(
        user_id=current_user_id, type=req.type, content=req.content,
        url=req.url, contact=req.contact, created_at=now_str,
    )
    db.add(report)

    # 检查黑名单
    if req.url:
        bl_result = await db.execute(
            select(Blacklist).where(
                Blacklist.type == "url", Blacklist.value == req.url, Blacklist.status == "active"
            )
        )
        bl = bl_result.scalar_one_or_none()
        if bl:
            bl.hit_count = (bl.hit_count or 0) + 1
            bl.last_hit_at = now_str
            report.status = "processing"
            report.result = "匹配黑名单记录"

    # 更新用户统计
    user.reported_items = (user.reported_items or 0) + 1
    user.points += POINTS_PER_REPORT

    await db.commit()

    # 检查徽章
    await db.refresh(user)
    new_badges = await check_and_award_badges(user, db)

    # 举报成功通知
    import uuid as _uuid
    db.add(Notification(
        id=_uuid.uuid4().hex[:12],
        user_id=user_id,
        title="举报已提交",
        content=f"你的举报「{req.content[:30]}...」已成功提交，感谢你的参与",
        type="success",
        source="report",
        link="/report",
        read=0,
        created_at=now_str,
    ))
    await db.commit()

    return ApiResponse(message="举报提交成功", data={
        "report_id": report.id,
        "points_earned": POINTS_PER_REPORT,
        "badge_unlocked": new_badges[0] if new_badges else None,
    })


@router.post("/knowledge/view/{user_id}", response_model=ApiResponse)
async def record_knowledge_view(user_id: str, req: dict, current_user_id: str = Depends(_verify_user), db: AsyncSession = Depends(get_db)):
    """记录知识查看"""
    # 以 Token 为准
    fraud_type_id = req.get("fraud_type_id", "")
    if not fraud_type_id:
        raise HTTPException(status_code=400, detail="缺少fraud_type_id")

    user_result = await db.execute(select(User).where(User.id == current_user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    knowledge_viewed = json.loads(user.knowledge_viewed) if user.knowledge_viewed else []
    if fraud_type_id not in knowledge_viewed:
        knowledge_viewed.append(fraud_type_id)
        user.knowledge_viewed = json.dumps(knowledge_viewed)
        user.points += 10

    await db.commit()

    await db.refresh(user)
    new_badges = await check_and_award_badges(user, db)

    return ApiResponse(data={
        "points_earned": 10,
        "badge_unlocked": new_badges[0] if new_badges else None,
    })


@router.post("/scenario/start/{scenario_id}", response_model=ApiResponse)
async def start_scenario(scenario_id: str, _user_id: str = Depends(_verify_user), db: AsyncSession = Depends(get_db)):
    """开始情景模拟 — 增加 play_count"""
    sc_result = await db.execute(select(Scenario).where(Scenario.id == scenario_id))
    scenario = sc_result.scalar_one_or_none()
    if not scenario:
        raise HTTPException(status_code=404, detail="情景不存在")
    scenario.play_count = (scenario.play_count or 0) + 1
    await db.commit()
    return ApiResponse(message="开始情景", data={"play_count": scenario.play_count})


@router.post("/scenario/complete/{user_id}", response_model=ApiResponse)
async def complete_scenario(user_id: str, req: dict, current_user_id: str = Depends(_verify_user), db: AsyncSession = Depends(get_db)):
    """完成情景模拟"""
    # 以 Token 为准
    scenario_id = req.get("scenario_id", "")
    # 兼容前端传 score 或 points
    points = req.get("points", 0) or req.get("score", 0)

    user_result = await db.execute(select(User).where(User.id == current_user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    completed = json.loads(user.completed_scenarios) if user.completed_scenarios else []
    if scenario_id not in completed:
        completed.append(scenario_id)
        user.completed_scenarios = json.dumps(completed)

    user.points += points

    # 更新情景模拟统计（仅增加 complete_count，play_count 由 start 端点负责）
    sc_result = await db.execute(select(Scenario).where(Scenario.id == scenario_id))
    scenario = sc_result.scalar_one_or_none()
    if scenario:
        scenario.complete_count = (scenario.complete_count or 0) + 1

    await db.commit()
    await db.refresh(user)
    new_badges = await check_and_award_badges(user, db)

    return ApiResponse(message="完成情景", data={
        "points_earned": points,
        "completed": completed,
        "badge_unlocked": new_badges[0] if new_badges else None,
    })
