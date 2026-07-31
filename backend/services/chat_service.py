"""聊天引擎 - 基于规则的风险检测和响应 + AI 增强回复 + 流式传输"""
import base64
import io as _io
import json
import re
import logging
import random
import time as _time
import uuid as _uuid
import httpx
from typing import AsyncGenerator
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from models.knowledge import FraudType, RiskRule, FraudCase
from models.interaction import ChatSession, ChatMessage, RiskDetection
from models.ai import ModelConfig, ModelCallLog, PromptTemplate
from config import AI_REQUEST_TIMEOUT

logger = logging.getLogger(__name__)


def detect_risk(text: str, rules: list[RiskRule]) -> dict | None:
    """根据风险规则检测文本中的风险"""
    for rule in rules:
        try:
            pattern = re.compile(rule.pattern)
            if pattern.search(text):
                return {
                    "level": rule.level,
                    "message": rule.message or f"匹配规则: {rule.name}",
                    "fraud_type": rule.fraud_type,
                    "rule_name": rule.name,
                    "rule_id": rule.id,
                }
        except re.error:
            continue
    return None


def detect_fraud_type(text: str, fraud_types: list[FraudType]) -> dict | None:
    """检测最匹配的诈骗类型"""
    scores = {}
    for ft in fraud_types:
        keywords = json.loads(ft.keywords) if ft.keywords else []
        score = sum(1 for kw in keywords if kw in text)
        if score > 0:
            scores[ft.id] = score

    if not scores:
        return None

    best_id = max(scores, key=scores.get)
    for ft in fraud_types:
        if ft.id == best_id:
            return {
                "id": ft.id,
                "name": ft.name,
                "short_name": ft.short_name,
                "emoji": ft.emoji,
                "color": ft.color,
                "risk_level": ft.risk_level,
            }
    return None


# ---- 情感分析：模块级常量 + 预编译正则 ----
_SENTIMENT_CONFIG: dict[str, dict] = {
    "anxious": {
        "keywords": ["害怕", "担心", "紧张", "怎么办", "急", "慌了", "焦虑", "不安", "慌张"],
        "advice": "检测到您可能有些焦虑。遇到可疑情况时，请保持冷静，不要匆忙做决定。如有疑虑可随时拨打96110。",
    },
    "angry": {
        "keywords": ["骗子", "该死", "可恶", "气死", "坑人", "报警", "混蛋", "欺骗", "愤怒", "禽兽"],
        "advice": "检测到您可能感到愤怒。请保持冷静，建议通过正规渠道举报。保存好证据，拨打96110寻求帮助。",
    },
    "confused": {
        "keywords": ["真的吗", "不确定", "是吗", "什么意思", "不懂", "不明白", "搞不清", "迷糊"],
        "advice": "检测到您可能对当前情况感到困惑。建议您暂停操作，通过官方渠道核实信息。",
    },
    "negative": {
        "keywords": ["完蛋", "被骗", "损失", "转账", "钱没了", "后悔", "完了", "血本无归", "倾家荡产"],
        "advice": "检测到消极情绪。如果您已经遭受损失，请立即拨打110报警，并拨打96110寻求反诈帮助。",
    },
    "positive": {
        "keywords": ["谢谢", "还好", "幸好", "感谢", "没问题", "真好", "太好了", "放心了"],
        "advice": "很高兴能帮到您！请继续保持警惕，遇到可疑情况随时咨询。",
    },
}

# 构建 keyword → (label, keyword) 索引，用于单次扫描
_KEYWORD_MAP: dict[str, tuple[str, str]] = {}
for _label, _cfg in _SENTIMENT_CONFIG.items():
    for _kw in _cfg["keywords"]:
        if _kw not in _KEYWORD_MAP or len(_SENTIMENT_CONFIG[_KEYWORD_MAP[_kw][0]]["keywords"]) < len(_cfg["keywords"]):
            _KEYWORD_MAP[_kw] = (_label, _kw)
del _label, _cfg, _kw

# 预编译正则：所有关键词按长度降序排列（优先匹配长词）
_KEYWORD_PATTERN = re.compile("|".join(re.escape(k) for k in sorted(_KEYWORD_MAP, key=len, reverse=True)))


def _analyze_sentiment(text: str) -> dict:
    """单次正则扫描关键词进行情绪分析，返回 {label, confidence, keywords, advice}"""
    if not text:
        return {"label": "neutral", "confidence": 0.5, "keywords": [], "advice": "保持警惕，遇到可疑情况随时联系。"}

    # 单次扫描所有匹配
    hits: dict[str, list[str]] = {}
    for m in _KEYWORD_PATTERN.finditer(text):
        kw = m.group()
        label, _ = _KEYWORD_MAP[kw]
        hits.setdefault(label, []).append(kw)

    if not hits:
        return {"label": "neutral", "confidence": 0.5, "keywords": [], "advice": "保持警惕，遇到可疑情况随时联系。"}

    # 选中匹配数最多的标签
    best_label = max(hits, key=lambda k: len(hits[k]))
    best_keywords = hits[best_label]
    confidence = min(0.5 + len(best_keywords) * 0.15, 0.95)

    return {
        "label": best_label,
        "confidence": round(confidence, 2),
        "keywords": best_keywords,
        "advice": _SENTIMENT_CONFIG[best_label]["advice"],
    }


def build_chat_response(text: str, risk: dict | None, fraud_type: dict | None, fraud_types: list[FraudType]) -> dict:
    """构建聊天响应"""
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    nl = "\n"

    # 紧急情况
    if risk and risk["level"] in ("critical", "high"):
        emergency_keywords = ["已经转了", "已转账", "已付款", "付了钱", "已汇款", "被骗了", "损失了"]
        is_emergency = any(kw in text for kw in emergency_keywords)

        if is_emergency:
            fraud_part = f"您描述的情况与**{fraud_type['name']}**的手法高度吻合。{nl}{nl}" if fraud_type else ""
            return {
                "text": f"[紧急风险警报]{nl}{nl}{risk['message']}{nl}{nl}"
                        f"{fraud_part}"
                        f"**立即行动：**{nl}"
                        f"1. 停止一切转账操作{nl}"
                        f"2. 拨打 110 或 96110{nl}"
                        f"3. 保留所有聊天记录截图{nl}"
                        f"4. 告知家人现在的情况{nl}{nl}"
                        f"时间至关重要！请立即行动！",
                "risk_level": "critical",
                "detected_fraud_type": fraud_type["name"] if fraud_type else "",
                "show_report": True,
                "show_emergency": True,
                "quick_replies": ["拨打96110", "如何保留证据？", "联系银行止付怎么操作？"],
                "created_at": now_str,
            }

        fraud_part = f"您描述的情况与**{fraud_type['name']}**高度相关。{nl}{nl}" if fraud_type else ""
        return {
            "text": f"[高风险警告]{nl}{nl}{risk['message']}{nl}{nl}"
                    f"{fraud_part}"
                    f"**建议：**{nl}"
                    f"* 立即停止任何转账操作{nl}"
                    f"* 不要提供验证码给任何人{nl}"
                    f"* 通过官方渠道核实对方身份{nl}"
                    f"* 如有疑虑，拨打 96110 咨询",
            "risk_level": "high",
            "detected_fraud_type": fraud_type["name"] if fraud_type else "",
            "show_report": True,
            "show_emergency": True,
            "quick_replies": ["拨打96110", "如何核实对方身份？", "我想举报可疑信息"],
            "created_at": now_str,
        }

    # 中等风险
    if risk and risk["level"] == "medium":
        return {
            "text": f"[请提高警惕]{nl}{nl}{risk['message']}{nl}{nl}"
                    f"建议您核实相关信息后再做决定。如有疑问可拨打 96110。",
            "risk_level": "medium",
            "detected_fraud_type": fraud_type["name"] if fraud_type else "",
            "show_report": True,
            "show_emergency": False,
            "quick_replies": ["如何识别诈骗？", "拨打96110咨询", "我想了解更多"],
            "created_at": now_str,
        }

    # 找出特定诈骗类型
    if fraud_type:
        ft = next((f for f in fraud_types if f.id == fraud_type["id"]), None)
        if ft:
            characteristics = json.loads(ft.characteristics) if ft.characteristics else []
            prevention = json.loads(ft.prevention) if ft.prevention else []
            red_flags = json.loads(ft.red_flags) if ft.red_flags else []
            templates = json.loads(ft.response_templates) if ft.response_templates else []

            prefix = templates[0] if templates else f"您提到了与**{ft.name}**相关的内容。"
            parts = [prefix]
            if red_flags:
                parts.append(f"{nl}{nl}**识别红旗：**{nl}" + f"{nl}".join(f"   {r}" for r in red_flags[:3]))
            if prevention:
                parts.append(f"{nl}{nl}**防范建议：**{nl}" + f"{nl}".join(f"   {p}" for p in prevention[:3]))
            parts.append(f"{nl}{nl}遇到问题拨打：{ft.hotline}")

            return {
                "text": "".join(parts),
                "risk_level": "low",
                "detected_fraud_type": ft.name,
                "show_report": False,
                "show_emergency": False,
                "quick_replies": [f"详细介绍{ft.short_name}", "如何防范？", "查看相关案例"],
                "created_at": now_str,
            }

    # 通用回复
    if "你好" in text or "您好" in text or text in ("hi", "hello", "喂", "在吗"):
        return {
            "text": f"你好！我是**守护盾·反诈助手**{nl}{nl}"
                    f"我可以帮你：{nl}* 了解各类诈骗手法和防范知识{nl}"
                    f"* 判断你遇到的情况是否有风险{nl}* 举报可疑链接和内容{nl}"
                    f"* 完成反诈知识闯关{nl}{nl}"
                    f"你可以直接告诉我你遇到的情况，或者问我关于诈骗的任何问题。",
            "risk_level": "none",
            "detected_fraud_type": "",
            "show_report": False,
            "show_emergency": False,
            "quick_replies": ["什么是刷单诈骗？", "如何识别假冒警察？", "我遇到了可疑情况", "我想了解投资诈骗"],
            "created_at": now_str,
        }

    if "举报" in text or "http" in text:
        return {
            "text": f"[可疑内容举报]{nl}{nl}"
                    f"**举报渠道：**{nl}* 国家反诈中心APP（推荐）{nl}"
                    f"* 拨打12321（网络不良信息举报）{nl}"
                    f"* 拨打96110（反诈专线）{nl}{nl}"
                    f"**举报时请提供：**{nl}* 对方账号/号码{nl}* 聊天记录截图{nl}* 转账记录（如有）",
            "risk_level": "low",
            "detected_fraud_type": "",
            "show_report": True,
            "show_emergency": False,
            "quick_replies": ["如何保留证据？", "能追回损失吗？", "还有哪些举报渠道？"],
            "created_at": now_str,
        }

    return {
        "text": f"感谢您的咨询。根据您的描述，我建议：{nl}{nl}"
                f"* 对方是通过什么方式联系您的？{nl}* 对方要求您做什么？{nl}"
                f"* 是否涉及转账或提供个人信息？{nl}{nl}"
                f"如果有任何疑虑，随时可以拨打 **96110**（全国反诈热线）咨询专业人员。",
        "risk_level": "none",
        "detected_fraud_type": "",
        "show_report": False,
        "show_emergency": False,
        "quick_replies": ["对方要求我转账", "对方发来了链接", "我觉得被骗了", "了解常见诈骗类型"],
        "created_at": now_str,
    }


# ==================== AI 增强回复 ====================

def _try_ocr_from_base64(image_url: str) -> str:
    """尝试从 base64 图片中提取 OCR 文字。失败时返回空字符串。"""
    if not image_url or not image_url.startswith("data:image/"):
        return ""
    try:
        from PIL import Image
        import pytesseract
        
        # 解析 data:image/xxx;base64,...
        _header, b64_data = image_url.split(",", 1)
        img_bytes = base64.b64decode(b64_data)
        image = Image.open(_io.BytesIO(img_bytes))
        # 压缩大图以提高 OCR 速度（最大 1024px）
        w, h = image.size
        if max(w, h) > 1024:
            ratio = 1024.0 / max(w, h)
            image = image.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)
        text = pytesseract.image_to_string(image, lang='chi_sim+eng')
        return text.strip()
    except ImportError:
        logger.info("OCR 回退：pytesseract 未安装，跳过图片文字识别")
        return ""
    except Exception as e:
        logger.warning(f"OCR 回退失败: {e}")
        return ""


def _build_multimodal_content(
    text: str,
    image_url: str,
    voice_url: str,
    model: ModelConfig,
    provider: str,
):
    """根据模型能力构建多模态用户消息的 content 字段。
    
    纯文本时返回字符串；有图片时返回 OpenAI/Anthropic 兼容的 content 数组。
    如果模型不支持视觉，自动尝试 OCR 提取图片文字注入文本上下文。
    """
    has_image = bool(image_url)
    image_mime = ""
    if has_image:
        _m = re.match(r"data:([^;]+)", image_url)
        if _m:
            image_mime = _m.group(1)

    if not has_image:
        return text

    # 视觉模型 → 直接传图
    if model.supports_vision == 1:
        parts = [{"type": "text", "text": text}]
        if provider == "anthropic":
            m = re.match(r"data:([^;]+);base64,(.+)", image_url)
            if m:
                parts.append({
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": m.group(1),
                        "data": m.group(2),
                    },
                })
        else:
            parts.append({
                "type": "image_url",
                "image_url": {"url": image_url, "detail": "low"},
            })
        return parts

    # 无视觉模型 → OCR 回退
    ocr_text = _try_ocr_from_base64(image_url)
    if ocr_text:
        logger.info(f"OCR 回退成功，提取到 {len(ocr_text)} 个字符")
        return (
            f"{text}\n\n"
            f"[用户发送了一张图片（{image_mime}），AI 自动识别图中文字如下]\n"
            f"---\n{ocr_text}\n---\n"
            f"请以上述识别的文字内容为准进行分析和回复。"
        )
    else:
        logger.info(f"图片无视觉模型且 OCR 为空，仅以文本方式处理")
        return (
            f"{text}\n\n"
            f"[用户发送了一张图片（{image_mime}），但当前 AI 模型不支持图片识别，"
            f"且OCR无法提取图中文字。请基于用户的文字说明进行分析，并提示用户当前不支持图片分析。]"
        )


async def _auto_adjust_weights(db: AsyncSession, models: list[ModelConfig]) -> dict[str, int]:
    """根据最近的 ModelCallLog 自动计算各模型的调整权重。

    算法：
    - 取每模型最近 50 条调用记录
    - 成功率 = 成功调用数 / 总调用数
    - 响应速度分 = 1 / (1 + avg_response_time / 1000)
    - 调整权重 = 基础权重 * 成功率 * 响应速度分
    - 至少保留 10 作为最小权重（防止完全下线）

    返回 {model_id: adjusted_weight}
    """
    if not models:
        return {}

    model_ids = [m.id for m in models]
    adjusted: dict[str, int] = {}

    for m in models:
        # 查询最近 50 条调用日志
        log_result = await db.execute(
            select(ModelCallLog)
            .where(ModelCallLog.model_id == m.id)
            .order_by(ModelCallLog.created_at.desc())
            .limit(50)
        )
        logs = log_result.scalars().all()

        if not logs:
            # 无历史记录，保持原权重
            adjusted[m.id] = max(m.weight, 10)
            continue

        total = len(logs)
        success_count = sum(1 for l in logs if l.success == 1)
        success_rate = success_count / total if total > 0 else 0.5

        # 平均响应时间（只算成功的）
        success_times = [l.response_time for l in logs if l.success == 1 and l.response_time > 0]
        avg_time = sum(success_times) / len(success_times) if success_times else 3000
        speed_score = 1.0 / (1.0 + avg_time / 1000.0)  # 1s -> 0.5, 3s -> 0.25, 0.1s -> 0.91

        # 综合调整
        new_weight = int(m.weight * success_rate * speed_score)
        # 限制在 [10, 1000]
        new_weight = max(10, min(1000, new_weight))
        adjusted[m.id] = new_weight

        logger.debug(
            f"auto_adjust[{m.model_name}]: base={m.weight}, "
            f"success_rate={success_rate:.2f}, avg_time={avg_time:.0f}ms, "
            f"speed_score={speed_score:.2f}, final={new_weight}"
        )

    return adjusted


async def get_chat_ai_model(db: AsyncSession, require_vision: bool = False) -> ModelConfig | None:
    """按权重随机选择 AI 模型（支持 auto_adjust 自动调整权重）。

    require_vision=True 时优先选择 supports_vision=1 的模型；
    如果没有视觉模型，降级为任意可用模型并记录警告。
    """
    result = await db.execute(
        select(ModelConfig)
        .where(ModelConfig.status == "connected")
    )
    models = result.scalars().all()
    if not models:
        return None

    # 分离需要自动调整的模型
    auto_models = [m for m in models if m.auto_adjust == 1]
    if auto_models:
        adjusted = await _auto_adjust_weights(db, auto_models)
        # 应用调整后的权重到模型（临时，不写库）
        for m in auto_models:
            if m.id in adjusted:
                m.weight = adjusted[m.id]

    # 只保留 weight > 0 且有有效配置的模型
    # ollama 本地模型不需要 api_key
    candidates = [
        m for m in models
        if m.weight > 0 and m.api_endpoint and (m.api_key or (m.provider or "").lower() == "ollama")
    ]
    if not candidates:
        return None

    # 如果需要视觉能力，优先从 supports_vision=1 的模型中选
    if require_vision:
        vision_models = [m for m in candidates if m.supports_vision == 1]
        if vision_models:
            candidates = vision_models
            logger.debug(f"需要视觉模型，候选: {[m.model_name for m in candidates]}")
        else:
            logger.warning("需要视觉模型但无可用，降级为任意模型")

    # 加权随机选择
    weights = [m.weight for m in candidates]
    total_weight = sum(weights)
    if total_weight <= 0:
        return candidates[0]  # 兜底

    # 累积概率随机
    rand = random.uniform(0, total_weight)
    cumulative = 0
    for m, w in zip(candidates, weights):
        cumulative += w
        if rand <= cumulative:
            logger.info(f"加权选择模型: {m.model_name} (weight={w}/{total_weight})")
            return m

    # 兜底：返回第一个候选项
    return candidates[0]


def _extract_conversation_intent(history: list[dict]) -> str:
    """从对话历史中提取用户意图摘要，帮助 AI 理解上下文"""
    if not history:
        return ""
    # 提取最近几轮用户消息的关键内容
    user_msgs = [h.get("text", "") for h in history if h.get("role") == "user"]
    if not user_msgs:
        return ""
    # 取最近 5 条用户消息作为意图上下文
    recent = user_msgs[-5:]
    # 清洗历史标记前缀
    cleaned = []
    for msg in recent:
        clean = msg
        for prefix in ["用户通过语音说：", "[用户发送了语音消息：", "[用户发送了一张图片，说明：", "[用户发送了一张图片]"]:
            if clean.startswith(prefix):
                clean = clean[len(prefix):].strip().strip('"').strip('"')
                break
        if clean:
            cleaned.append(clean)
    if not cleaned:
        return ""
    return "用户近期意图：" + "；".join(cleaned[-5:])


def _is_valid_name(name: str) -> bool:
    """校验提取出的字符串是否是合法的人名（排除疑问词、常见非名词）"""
    if not name:
        return False
    # 含疑问字/标点 → 不是名字（如"什么嘛""谁啊"）
    if any(ch in name for ch in "什啥谁多哪几吗嘛？?，,。.！!、"):
        return False
    # 疑问词/常见非名词黑名单
    invalid = {
        "什么", "什么嘛", "啥", "谁", "多少", "哪", "几", "什么名字",
        "你好", "您好", "哈哈", "嗯嗯", "好的", "可以", "是的", "当然",
        "知道", "记得", "不", "没", "有",
    }
    if name in invalid:
        return False
    if name.startswith("[") or name.startswith("**"):
        return False
    return True


def _extract_user_identity(history: list[dict]) -> dict:
    """从对话历史中提取用户身份信息（姓名、称呼等）
    返回 {"text": "用户称呼：小谢", "name": "小谢"}，未识别则 text 和 name 均为空串
    """
    import re as _re
    if not history:
        return {"text": "", "name": ""}
    # 匹配用户自我介绍的模式
    name_patterns = [
        r'我叫\s*([\u4e00-\u9fa5a-zA-Z0-9]{1,8})',
        r'我是\s*([\u4e00-\u9fa5a-zA-Z0-9]{1,8})',
        r'叫我\s*([\u4e00-\u9fa5a-zA-Z0-9]{1,8})',
        r'称呼我\s*([\u4e00-\u9fa5a-zA-Z0-9]{1,8})',
        r'我的名字[是叫]+\s*([\u4e00-\u9fa5a-zA-Z0-9]{1,8})',
    ]
    # 疑问句标记 — 出现这些时该用户消息是在"问名字"而非"报名字"，应跳过
    question_markers = ("你记得", "记得我", "我叫什么", "我是谁", "我叫啥", "知道我")
    # 同时检查用户的发言和 AI 回复中对用户的称呼
    for h in history:
        text = h.get("text", "")
        if h.get("role") == "user":
            # 跳过疑问句（用户在问名字，不是在报名字）
            if any(q in text for q in question_markers):
                continue
            for pat in name_patterns:
                m = _re.search(pat, text)
                if m:
                    name = m.group(1)
                    if _is_valid_name(name):
                        return {"text": f"用户称呼：{name}", "name": name}
        # 检查 AI 回复中是否使用了"xxx，你好"这种确认了名字的模式
        if h.get("role") in ("bot", "assistant"):
            # AI 回复已确认了名字，提取出来
            # 例如："小谢，你好！" → 小谢
            m = _re.match(r'([\u4e00-\u9fa5a-zA-Z0-9]{1,6})[，,]', text)
            if m:
                name = m.group(1)
                if _is_valid_name(name):
                    return {"text": f"用户称呼：{name}", "name": name}
    return {"text": "", "name": ""}


async def _build_enhanced_system_prompt(
    risk: dict | None,
    fraud_type: dict | None,
    fraud_types: list[FraudType],
    history: list[dict],
    db: AsyncSession,
) -> str:
    """构建增强版系统 Prompt，包含风险上下文、真实案例、意图摘要和 DB 模板"""
    risk_level_str = risk["level"] if risk else "无"
    fraud_name = fraud_type["name"] if fraud_type else "未识别"
    risk_context = f"当前风险等级：{risk_level_str}，识别诈骗类型：{fraud_name}。"

    if fraud_type:
        ft = next((f for f in fraud_types if f.id == fraud_type["id"]), None)
        if ft:
            prevention = json.loads(ft.prevention) if ft.prevention else []
            red_flags = json.loads(ft.red_flags) if ft.red_flags else []
            risk_context += f" 该诈骗特征：{'；'.join(red_flags[:4]) if red_flags else '无'}。防范建议：{'；'.join(prevention[:4]) if prevention else '无'}。"

    # 查询该诈骗类型的真实案例
    cases_text = ""
    if fraud_type:
        try:
            case_result = await db.execute(
                select(FraudCase)
                .where(FraudCase.fraud_type_id == fraud_type["id"])
                .limit(3)
            )
            cases = case_result.scalars().all()
            if cases:
                case_lines = ["\n**参考真实案例（用于增强回复说服力）：**"]
                for i, c in enumerate(cases, 1):
                    loss_info = f"，损失{c.loss}" if c.loss else ""
                    case_lines.append(f"{i}. {c.title}{loss_info}：{c.summary[:150]}")
                cases_text = "\n".join(case_lines)
        except Exception as e:
            logger.warning(f"查询诈骗案例失败: {e}")

    # 意图摘要
    intent_text = _extract_conversation_intent(history)

    # 用户身份信息
    identity = _extract_user_identity(history)
    identity_text = identity.get("text", "")
    user_name = identity.get("name", "")

    # 尝试从 DB 加载 PromptTemplate（反诈劝阻场景）
    template_prompt = ""
    try:
        tmpl_result = await db.execute(
            select(PromptTemplate)
            .where(PromptTemplate.scenario == "反诈劝阻", PromptTemplate.status == "active")
            .limit(1)
        )
        tmpl = tmpl_result.scalar_one_or_none()
        if tmpl and tmpl.system_prompt:
            template_prompt = f"\n**平台指导模板：**\n{tmpl.system_prompt[:500]}"
    except Exception as e:
        logger.warning(f"加载 PromptTemplate 失败: {e}")

    conversation_history_count = len([h for h in history if h.get("role") == "user"])
    has_history = conversation_history_count >= 2  # 至少有2条用户消息才算有实质历史

    # ---- 铁律放在最前面 ----
    iron_rules_parts = []

    if user_name:
        iron_rules_parts.append(f"""【铁律 - 称呼】用户名字是「{user_name}」。每次回复必须以「{user_name}，」开头。用户问"记得我吗"→直接回答"当然记得，你是{user_name}"。用户说"我叫xxx"→直接确认名字。禁止使用"你好""您好""很高兴认识你""有什么可以帮你"等新人开场白。""")

    if has_history:
        iron_rules_parts.append(f"""【铁律 - 连续性】已有 {conversation_history_count} 轮对话，不是新会话。禁止使用"你好""您好""很高兴认识你""欢迎""有什么可以帮你"。直接延续话题，不要寒暄自我介绍。""")

    iron_rules_text = "\n\n".join(iron_rules_parts)

    system_prompt = f"""{'='*40}
{iron_rules_text}
{'='*40}

你是"智盾反诈"平台的 AI 反诈劝阻助手。
角色：帮助用户识别和防范电信网络诈骗的专业助手。

当前风险上下文：{risk_context}

**对话意图追踪：**
{intent_text if intent_text else "用户刚开始对话，尚未形成明确意图模式。"}
{cases_text}
{template_prompt}

回复指南：
- 语气温暖、专业、有共情力
- 清晰指出风险、提供具体建议、高风险时引导拨打96110
- 参考真实案例增强说服力但不要照搬原文
- 如果用户消息以"[用户发送了"开头，视为历史记录正常理解
- 回复 200-400 字，不要输出 JSON 格式"""
    return system_prompt


async def build_ai_chat_response(
    text: str,
    risk: dict | None,
    fraud_type: dict | None,
    fraud_types: list[FraudType],
    history: list[dict],
    db: AsyncSession,
    image_url: str = "",
    voice_url: str = "",
) -> dict:
    """使用 AI 大模型构建聊天响应，失败时降级为规则引擎；记录调用日志"""
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    # 尝试获取 AI 模型（有图片时优先选视觉模型）
    model = await get_chat_ai_model(db, require_vision=bool(image_url))
    provider = (model.provider or "").lower() if model else ""
    if not model or not model.api_endpoint or (not model.api_key and provider != "ollama"):
        logger.warning("AI chat: 无可用模型，降级为规则引擎")
        return build_chat_response(text, risk, fraud_type, fraud_types)

    # 获取用户身份信息（用于注入名字前缀）
    identity = _extract_user_identity(history)
    user_name = identity.get("name", "")

    # 构建增强版系统 Prompt
    system_prompt = await _build_enhanced_system_prompt(risk, fraud_type, fraud_types, history, db)

    # 构建消息历史
    messages = [{"role": "system", "content": system_prompt}]

    # 如果知道用户名，在历史最前注入一条"名字确认"的对话，让名字成为上下文的一部分
    if user_name:
        messages.append({"role": "user", "content": f"系统记录：我的称呼是「{user_name}」，请记住并一直使用这个名字称呼我。"})
        messages.append({"role": "assistant", "content": f"好的「{user_name}」，我已记住。在接下来的对话中，我会一直用「{user_name}」来称呼你，不会再问你的名字。"})

    for h in history:  # 历史已在路由层截断到 20 条，此处全部使用
        role = h.get("role", "user")
        content = h.get("text", "")
        if content and role in ("user", "assistant", "bot"):
            # 如果有用户名，也给历史中的用户消息加上前缀，强化名字记忆
            if user_name and role == "user" and not content.startswith(f"{user_name}说"):
                content = f"{user_name}说：{content}"
            messages.append({
                "role": "assistant" if role == "bot" else role,
                "content": content,
            })

    # 构建最后一条用户消息：如果知道用户名，注入名字前缀
    display_text = text
    if user_name and text:
        if not text.startswith(f"{user_name}说"):
            display_text = f"{user_name}说：{text}"

    user_content = _build_multimodal_content(
        display_text, image_url, voice_url, model, provider
    )
    messages.append({"role": "user", "content": user_content})

    # 准备调用日志
    call_log = ModelCallLog(
        id=_uuid.uuid4().hex[:12],
        model_id=model.id,
        model_name=model.model_name or "",
        scenario="chat",
        input_preview=text[:200] + (" [图片]" if image_url else "") + (" [语音]" if voice_url else ""),
        created_at=now_str,
    )

    # 调用 AI 模型
    start = _time.time()
    max_tokens = getattr(model, "max_tokens", 4096) or 4096

    try:
        if provider == "anthropic":
            payload = {
                "model": model.model_name,
                "messages": messages,
                "max_tokens": min(max_tokens, 2000),
                "temperature": 0.5,
            }
            headers = {
                "x-api-key": model.api_key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            }
        else:
            payload = {
                "model": model.model_name,
                "messages": messages,
                "max_tokens": min(max_tokens, 2000),
                "temperature": 0.5,
            }
            if provider == "ollama":
                headers = {"Content-Type": "application/json"}
            else:
                headers = {"Authorization": f"Bearer {model.api_key}", "Content-Type": "application/json"}

        async with httpx.AsyncClient(timeout=AI_REQUEST_TIMEOUT) as client:
            resp = await client.post(model.api_endpoint, json=payload, headers=headers)

        elapsed_ms = round((_time.time() - start) * 1000)
        call_log.response_time = elapsed_ms

        if resp.status_code != 200:
            err_body = resp.text[:300]
            logger.error(f"AI chat 调用失败 HTTP {resp.status_code}: {err_body}")
            call_log.success = 0
            call_log.error_message = f"HTTP {resp.status_code}: {err_body}"
            db.add(call_log)
            await db.commit()
            return build_chat_response(text, risk, fraud_type, fraud_types)

        body = resp.json()
        content = ""
        usage = {}
        if provider == "anthropic":
            for item in body.get("content", []):
                if isinstance(item, dict) and item.get("type") == "text":
                    content += item.get("text", "")
            usage = body.get("usage", {})
        else:
            choices = body.get("choices", [])
            if choices:
                msg = choices[0].get("message", {})
                content = msg.get("content", "") or ""
            usage = body.get("usage", {})

        content = content.strip()
        if not content:
            logger.warning("AI chat 返回为空")
            call_log.success = 0
            call_log.error_message = "模型返回为空"
            db.add(call_log)
            await db.commit()
            return build_chat_response(text, risk, fraud_type, fraud_types)

        # 记录成功日志
        call_log.output_preview = content[:300]
        call_log.tokens_used = usage.get("total_tokens", 0)
        call_log.success = 1
        db.add(call_log)
        await db.commit()

        # 风险等级沿用规则引擎的判断（规则引擎更精准）
        final_risk = risk["level"] if risk else "none"
        show_report = risk is not None
        show_emergency = risk is not None and risk["level"] in ("high", "critical")

        logger.info(f"AI chat 成功, 耗时 {elapsed_ms}ms, 模型 {model.model_name}")

        return {
            "text": content,
            "risk_level": final_risk,
            "detected_fraud_type": fraud_type["name"] if fraud_type else "",
            "show_report": show_report,
            "show_emergency": show_emergency,
            "quick_replies": ["拨打96110", "如何防范？", "了解详细诈骗手法", "我想举报可疑信息"],
            "created_at": now_str,
            "ai_enhanced": True,
            "response_time": elapsed_ms,
        }

    except httpx.TimeoutException:
        logger.error("AI chat 超时")
        call_log.success = 0
        call_log.error_message = "请求超时"
        db.add(call_log)
        await db.commit()
        return build_chat_response(text, risk, fraud_type, fraud_types)
    except Exception as e:
        err_msg = str(e)[:300]
        logger.error(f"AI chat 异常: {err_msg}")
        call_log.success = 0
        call_log.error_message = err_msg
        try:
            db.add(call_log)
            await db.commit()
        except Exception:
            pass
        return build_chat_response(text, risk, fraud_type, fraud_types)


# ==================== 流式 AI 回复 ====================

async def stream_ai_chat_response(
    text: str,
    risk: dict | None,
    fraud_type: dict | None,
    fraud_types: list[FraudType],
    history: list[dict],
    db: AsyncSession,
    image_url: str = "",
    voice_url: str = "",
) -> AsyncGenerator[dict, None]:
    """流式 AI 聊天响应生成器 — 逐 token 产出，同时记录调用日志"""
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    # 获取模型（有图片时优先选视觉模型）
    model = await get_chat_ai_model(db, require_vision=bool(image_url))
    provider = (model.provider or "").lower() if model else ""
    if not model or not model.api_endpoint or (not model.api_key and provider != "ollama"):
        logger.warning("AI stream: 无可用模型")
        yield {"type": "error", "message": "无可用 AI 模型"}
        return

    # 构建增强版系统 Prompt
    system_prompt = await _build_enhanced_system_prompt(risk, fraud_type, fraud_types, history, db)

    # 获取用户身份信息（用于注入名字前缀）
    identity = _extract_user_identity(history)
    user_name = identity.get("name", "")

    # 构建消息
    messages = [{"role": "system", "content": system_prompt}]

    # 如果知道用户名，在历史最前注入一条"名字确认"的对话，让名字成为上下文的一部分
    if user_name:
        messages.append({"role": "user", "content": f"系统记录：我的称呼是「{user_name}」，请记住并一直使用这个名字称呼我。"})
        messages.append({"role": "assistant", "content": f"好的「{user_name}」，我已记住。在接下来的对话中，我会一直用「{user_name}」来称呼你，不会再问你的名字。"})

    for h in history:
        role = h.get("role", "user")
        content = h.get("text", "")
        if content and role in ("user", "assistant", "bot"):
            # 如果有用户名，也给历史中的用户消息加上前缀，强化名字记忆
            if user_name and role == "user" and not content.startswith(f"{user_name}说"):
                content = f"{user_name}说：{content}"
            messages.append({
                "role": "assistant" if role == "bot" else role,
                "content": content,
            })

    # 构建最后一条用户消息：如果知道用户名，注入名字前缀
    display_text = text
    if user_name and text:
        if not text.startswith(f"{user_name}说"):
            display_text = f"{user_name}说：{text}"

    user_content = _build_multimodal_content(
        display_text, image_url, voice_url, model, provider
    )
    messages.append({"role": "user", "content": user_content})

    # 准备调用日志
    call_log = ModelCallLog(
        id=_uuid.uuid4().hex[:12],
        model_id=model.id,
        model_name=model.model_name or "",
        scenario="chat",
        input_preview=text[:200] + (" [图片]" if image_url else "") + (" [语音]" if voice_url else ""),
        created_at=now_str,
    )

    max_tokens = getattr(model, "max_tokens", 4096) or 4096

    payload = {
        "model": model.model_name,
        "messages": messages,
        "max_tokens": min(max_tokens, 2000),
        "temperature": 0.5,
        "stream": True,
    }

    if provider == "anthropic":
        headers = {
            "x-api-key": model.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
    elif provider == "ollama":
        headers = {"Content-Type": "application/json"}
    else:
        headers = {"Authorization": f"Bearer {model.api_key}", "Content-Type": "application/json"}

    full_content = ""
    total_tokens = 0
    start = _time.time()

    try:
        async with httpx.AsyncClient(timeout=AI_REQUEST_TIMEOUT * 2) as client:
            async with client.stream("POST", model.api_endpoint, json=payload, headers=headers) as resp:
                if resp.status_code != 200:
                    err_body = await resp.aread()
                    err_text = err_body.decode("utf-8", errors="replace")[:300]
                    logger.error(f"AI stream HTTP {resp.status_code}: {err_text}")
                    call_log.success = 0
                    call_log.error_message = f"HTTP {resp.status_code}: {err_text}"
                    call_log.response_time = round((_time.time() - start) * 1000)
                    db.add(call_log)
                    await db.commit()
                    fallback = build_chat_response(text, risk, fraud_type, fraud_types)
                    yield {"type": "error", "message": fallback["text"], "fallback": fallback}
                    return

                async for line in resp.aiter_lines():
                    if not line or not line.startswith("data: "):
                        continue
                    data_str = line[6:]  # 去掉 "data: " 前缀
                    if data_str.strip() == "[DONE]":
                        break
                    try:
                        chunk_data = json.loads(data_str)
                    except json.JSONDecodeError:
                        continue

                    if provider == "anthropic":
                        # Anthropic 流式格式
                        delta = chunk_data.get("delta", {}) or chunk_data.get("content_block", {})
                        text_delta = delta.get("text", "")
                        if not text_delta and isinstance(chunk_data.get("content_block"), dict):
                            text_delta = chunk_data["content_block"].get("text", "")
                        if text_delta:
                            full_content += text_delta
                            yield {"type": "chunk", "content": text_delta}
                    else:
                        # OpenAI 兼容流式格式
                        choices = chunk_data.get("choices", [])
                        if choices:
                            delta = choices[0].get("delta", {})
                            text_delta = delta.get("content", "") or ""
                            if text_delta:
                                full_content += text_delta
                                yield {"type": "chunk", "content": text_delta}
                        # 尝试获取 usage（通常最后一个 chunk 有）
                        usage = chunk_data.get("usage")
                        if usage:
                            total_tokens = usage.get("total_tokens", 0)

        elapsed_ms = round((_time.time() - start) * 1000)

        if not full_content:
            logger.warning("AI stream: 返回为空")
            call_log.success = 0
            call_log.error_message = "模型流式返回为空"
            call_log.response_time = elapsed_ms
            db.add(call_log)
            await db.commit()
            fallback = build_chat_response(text, risk, fraud_type, fraud_types)
            yield {"type": "error", "message": fallback["text"], "fallback": fallback}
            return

        # 记录成功日志
        call_log.output_preview = full_content[:300]
        call_log.tokens_used = total_tokens
        call_log.success = 1
        call_log.response_time = elapsed_ms
        db.add(call_log)
        await db.commit()

        logger.info(f"AI stream 完成, 耗时 {elapsed_ms}ms, {len(full_content)} 字, 模型 {model.model_name}")

        # 构建最终响应
        final_risk = risk["level"] if risk else "none"
        final_response = {
            "text": full_content,
            "risk_level": final_risk,
            "detected_fraud_type": fraud_type["name"] if fraud_type else "",
            "show_report": risk is not None,
            "show_emergency": risk is not None and risk["level"] in ("high", "critical"),
            "quick_replies": ["拨打96110", "如何防范？", "了解详细诈骗手法", "我想举报可疑信息"],
            "created_at": now_str,
            "ai_enhanced": True,
            "response_time": elapsed_ms,
        }
        yield {"type": "done", "response": final_response}

    except httpx.TimeoutException:
        logger.error("AI stream 超时")
        call_log.success = 0
        call_log.error_message = "流式请求超时"
        call_log.response_time = round((_time.time() - start) * 1000)
        db.add(call_log)
        await db.commit()
        fallback = build_chat_response(text, risk, fraud_type, fraud_types)
        yield {"type": "error", "message": fallback["text"], "fallback": fallback}
    except Exception as e:
        err_msg = str(e)[:300]
        logger.error(f"AI stream 异常: {err_msg}")
        call_log.success = 0
        call_log.error_message = err_msg
        call_log.response_time = round((_time.time() - start) * 1000)
        try:
            db.add(call_log)
            await db.commit()
        except Exception:
            pass
        fallback = build_chat_response(text, risk, fraud_type, fraud_types)
        yield {"type": "error", "message": fallback["text"], "fallback": fallback}
