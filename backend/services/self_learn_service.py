"""
Self-Learning 服务 - AI 生成引擎
负责从原始数据读取样本 → 调用 AI 模型生成新内容 → 创建审核记录 → 更新任务统计
"""
import json
import random
import time as _time
from datetime import datetime, timezone

import httpx
from sqlalchemy import select

from database import async_session
from models.ai import ModelConfig, SelfLearnTask, SelfLearnReview
from models.knowledge import FraudCase, FraudType, RiskRule, KnowledgeArticle
from models.user import gen_id

_now_str = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

_TYPE_LABELS = {
    "fraud_case": "诈骗案例",
    "script": "反诈劝阻话术",
    "risk_rule": "风险检测规则",
    "knowledge": "反诈知识条目",
}


async def run_self_learn_task(task_id: str):
    """在后台运行自我学习任务（由 start 端点通过 asyncio.create_task 触发）。"""
    async with async_session() as db:
        try:
            # ---- 1. 载入任务 ----
            result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
            task = result.scalar_one_or_none()
            if not task or task.status != "running":
                return

            # ---- 2. 载入模型配置 ----
            result = await db.execute(select(ModelConfig).where(ModelConfig.id == task.model_id))
            model_cfg = result.scalar_one_or_none()
            if not model_cfg or not model_cfg.api_endpoint or not model_cfg.api_key:
                task.status = "idle"
                task.error_message = "所选模型不可用（缺少 API Endpoint 或 Key）"
                await db.commit()
                return

            # ---- 3. 解析来源类型 ----
            source_types: list[str] = json.loads(task.source_types) if task.source_types else []
            if not source_types:
                task.status = "completed"
                task.completed_at = _now_str()
                await db.commit()
                return

            gen_count = max(1, task.generation_count or 10)
            temperature = task.temperature or 0.7
            top_p = task.top_p or 0.9
            provider = (model_cfg.provider or "").lower()

            total_generated = task.total_generated or 0

            # ---- 4. 逐类型生成 ----
            for source_type in source_types:
                if task.status != "running":
                    break

                source_items = await _fetch_source_data(db, source_type, task.source_filter)
                if not source_items:
                    continue

                # 每个类型生成指定数量（不超过样本数 * 2）
                per_type_count = max(1, gen_count // len(source_types))
                per_type_count = min(per_type_count, len(source_items) * 2 + 1)

                for _ in range(per_type_count):
                    if task.status != "running":
                        break

                    sample = random.choice(source_items)
                    try:
                        review = await _generate_one_item(
                            db=db, task=task, model_cfg=model_cfg,
                            source_type=source_type, sample=sample,
                            temperature=temperature, top_p=top_p, provider=provider,
                        )
                        if review:
                            db.add(review)
                            total_generated += 1
                            task.total_generated = total_generated
                            await db.commit()
                    except Exception:
                        # 单条失败不中断整个任务
                        pass

            # ---- 5. 完成任务 ----
            if task.status == "running":
                task.status = "completed"
                task.completed_at = _now_str()
                await db.commit()

        except Exception as exc:
            # 致命错误：回退任务状态并记录
            try:
                result = await db.execute(select(SelfLearnTask).where(SelfLearnTask.id == task_id))
                task = result.scalar_one_or_none()
                if task:
                    task.status = "idle"
                    task.error_message = str(exc)[:500]
                    await db.commit()
            except Exception:
                pass


# ---------------------------------------------------------------------------
# 数据获取
# ---------------------------------------------------------------------------

async def _fetch_source_data(db, source_type: str, source_filter: str) -> list[dict]:
    """根据来源类型和筛选条件拉取原始样本数据（最多 50 条）。"""
    items: list[dict] = []

    if source_type == "fraud_case":
        if source_filter == "high":
            query = (
                select(FraudCase)
                .join(FraudType, FraudCase.fraud_type_id == FraudType.id)
                .where(FraudType.risk_level.in_(["high", "critical"]))
                .limit(50)
            )
        else:
            query = select(FraudCase).limit(50)
        result = await db.execute(query)
        for fc in result.scalars():
            items.append({
                "id": fc.id, "title": fc.title, "summary": fc.summary,
                "loss": fc.loss, "fraud_type_id": fc.fraud_type_id,
            })

    elif source_type == "script":
        result = await db.execute(select(FraudType).limit(20))
        for ft in result.scalars():
            for field in ["typical_script", "response_templates"]:
                raw = getattr(ft, field, "") or ""
                arr = json.loads(raw) if raw else []
                for s in arr:
                    if isinstance(s, str) and s.strip():
                        items.append({
                            "id": ft.id, "name": ft.name, "script": s,
                            "fraud_type": ft.name,
                        })

    elif source_type == "risk_rule":
        query = select(RiskRule)
        if source_filter == "high":
            query = query.where(RiskRule.level.in_(["high", "critical"]))
        query = query.limit(50)
        result = await db.execute(query)
        for rr in result.scalars():
            items.append({
                "id": rr.id, "name": rr.name, "pattern": rr.pattern,
                "level": rr.level, "fraud_type": rr.fraud_type,
                "message": rr.message,
            })

    elif source_type == "knowledge":
        query = select(KnowledgeArticle)
        if source_filter == "high":
            query = query.order_by(KnowledgeArticle.view_count.desc())
        query = query.limit(50)
        result = await db.execute(query)
        for ka in result.scalars():
            items.append({
                "id": ka.id, "title": ka.title,
                "content": (ka.content or "")[:500],
                "category": ka.category,
            })

    return items


# ---------------------------------------------------------------------------
# AI 生成单条
# ---------------------------------------------------------------------------

async def _generate_one_item(
    db,
    task: SelfLearnTask,
    model_cfg: ModelConfig,
    source_type: str,
    sample: dict,
    temperature: float,
    top_p: float,
    provider: str,
) -> SelfLearnReview | None:
    """调用 AI 模型生成一条内容，返回 SelfLearnReview 记录（不写入数据库）。"""

    prompt = _build_prompt(source_type, _TYPE_LABELS.get(source_type, source_type), sample)

    # ---- 构造请求 ----
    if provider == "anthropic":
        payload = {
            "model": model_cfg.model_name or "claude-3-5-sonnet-20241022",
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": 3000,
            "temperature": temperature,
        }
        headers = {
            "x-api-key": model_cfg.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
    else:
        payload = {
            "model": model_cfg.model_name or "default",
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": 3000,
            "temperature": temperature,
            "top_p": top_p,
        }
        headers = {
            "Authorization": f"Bearer {model_cfg.api_key}",
            "Content-Type": "application/json",
        }

    start = _time.time()
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(model_cfg.api_endpoint, json=payload, headers=headers)
    except Exception:
        return None

    if resp.status_code != 200:
        return None

    body = resp.json()

    # ---- 解析响应 ----
    content = ""
    if provider == "anthropic":
        content_list = body.get("content", [])
        if isinstance(content_list, list):
            for item in content_list:
                if isinstance(item, dict) and item.get("type") == "text":
                    content += item.get("text", "")
    else:
        choices = body.get("choices", [])
        if choices:
            msg = choices[0].get("message", {})
            content = msg.get("content", "") or ""

    if not content:
        return None

    # 去除代码块标记
    content = content.strip()
    if content.startswith("```"):
        parts = content.split("\n", 1)
        content = parts[-1] if len(parts) > 1 else content
        if content.endswith("```"):
            content = content[:-3].strip()
        elif "```" in content:
            content = content.rsplit("```", 1)[0].strip()

    # JSON 解析
    try:
        generated = json.loads(content)
    except json.JSONDecodeError:
        generated = {"raw_content": content, "type": source_type}

    # AI 自评（调用真实 AI 模型评估，失败时自动回退规则方法）
    ai_score, ai_eval, contam_risk, risk_reason = await _ai_evaluate(
        generated, sample, source_type, model_cfg, provider,
    )

    # 原始数据快照
    original_data = [sample]
    source_ids = [sample.get("id", "")]
    source_names = [sample.get("title") or sample.get("name") or ""]

    return SelfLearnReview(
        id=gen_id(),
        task_id=task.id,
        task_name=task.name,
        version=task.version,
        source_ids=json.dumps(source_ids, ensure_ascii=False),
        source_names=json.dumps(source_names, ensure_ascii=False),
        generated_type=source_type,
        generated_data=json.dumps(generated, ensure_ascii=False),
        original_data=json.dumps(original_data, ensure_ascii=False),
        ai_score=ai_score,
        ai_evaluation=ai_eval,
        contamination_risk=contam_risk,
        risk_reason=risk_reason,
        status="pending",
        created_at=_now_str(),
    )


# ---------------------------------------------------------------------------
# Prompt 构造
# ---------------------------------------------------------------------------

def _build_prompt(source_type: str, type_name: str, sample: dict) -> str:
    """为不同生成类型构造 AI 提示词。"""
    sample_str = json.dumps(sample, ensure_ascii=False, indent=2)

    return f"""你是一个专业的反诈教育平台内容生成器。请基于以下"{type_name}"类型的原始样本，生成一个全新、合理、不重复的内容。

=== 原始样本（参考风格与结构）===
{sample_str}

=== 要求 ===
1. 生成的内容必须是全新创作的，不得照抄原始样本
2. 保持与原始样本相同的 JSON 结构（key 名一致）
3. 内容真实可信，符合反诈教育场景
4. 文字流畅、逻辑清晰，汉字之间不要插入多余空格

请只返回 JSON 格式（不要包裹在 ```json``` 代码块中）。"""


# ---------------------------------------------------------------------------
# AI 自评估 —— 调用真实 AI 模型进行内容评分和污染风险检测
# ---------------------------------------------------------------------------

def _compute_ai_score(generated: dict, source_type: str) -> int:
    """规则评分（作为 AI 不可用时的 fallback，60-95）。"""
    score = 60

    if not generated:
        return score

    if source_type == "fraud_case":
        if generated.get("title") and len(str(generated.get("title", ""))) >= 5:
            score += 10
        if generated.get("summary") and len(str(generated.get("summary", ""))) >= 20:
            score += 10
        if generated.get("loss"):
            score += 5

    elif source_type == "script":
        text = str(generated)
        if len(text) >= 50:
            score += 10
        if any(kw in text for kw in ["劝阻", "诈骗", "提醒", "警告", "防范"]):
            score += 10
        if len(text) >= 100:
            score += 5

    elif source_type == "risk_rule":
        if generated.get("pattern"):
            score += 10
        if generated.get("level") or generated.get("risk_level"):
            score += 5
        if generated.get("name"):
            score += 5

    elif source_type == "knowledge":
        if generated.get("title") and len(str(generated.get("title", ""))) >= 8:
            score += 10
        if generated.get("content") and len(str(generated.get("content", ""))) >= 30:
            score += 10

    return min(score + 5, 95)


def _self_evaluate(generated: dict, sample: dict, source_type: str) -> tuple[str, str, str]:
    """规则评估（作为 AI 不可用时的 fallback）。返回 (评价文字, 污染风险等级, 风险原因)。"""
    gen_str = json.dumps(generated, ensure_ascii=False).lower()

    contam_risk = "low"
    risk_reason = "内容与原样本差异明显，污染风险低"

    for key in ("title", "name"):
        if sample.get(key) and generated.get(key):
            if str(sample[key]).strip() == str(generated[key]).strip():
                contam_risk = "high"
                risk_reason = f"生成内容的 {key} 与原样本完全相同"
                break

    suspicious = ["重复", "同上", "略", "见上文"]
    if contam_risk == "low":
        for pat in suspicious:
            if pat in gen_str:
                contam_risk = "medium"
                risk_reason = f"检测到可疑占位模式: {pat}"
                break

    evaluation = f"AI自动评估：内容结构完整，综合评分 {_compute_ai_score(generated, source_type)} 分，建议人工复核。"
    return evaluation, contam_risk, risk_reason


# ---------------------------------------------------------------------------
# 真实 AI 评估（核心改动）
# ---------------------------------------------------------------------------

def _build_eval_prompt(generated: dict, sample: dict, source_type: str) -> str:
    """构造 AI 评估提示词，要求 AI 返回结构化 JSON 评分结果。"""
    source_label = _TYPE_LABELS.get(source_type, source_type)
    gen_str = json.dumps(generated, ensure_ascii=False, indent=2)
    sample_str = json.dumps(sample, ensure_ascii=False, indent=2)

    return f"""你是一个反诈内容质量审核专家。请对以下 AI 生成的"{source_label}"内容进行评分和污染风险评估。

=== 原始参考样本 ===
{sample_str}

=== AI 生成内容 ===
{gen_str}

=== 评估维度 ===
1. **内容质量评分（score: 0-100）**：
   - 结构完整性：是否具备该类型应有的所有必要字段
   - 内容合理性：描述是否真实可信，符合反诈教育场景
   - 文字表达：语言是否流畅自然，无语法错误
   - 实用性：是否对反诈教育有实际价值

2. **污染风险评估（risk: low/medium/high）**：
   - low：与原样本差异明显，属于合理创作
   - medium：与原样本有一定相似度，但核心内容不同
   - high：明显照搬或抄袭原样本，标题/核心内容高度雷同

3. **综合评语（evaluation）**：50字以内的简要评价
4. **风险原因（risk_reason）**：30字以内，说明判定依据

请只返回以下 JSON 格式（不要包裹在代码块中）：
{{"score": 85, "risk": "low", "evaluation": "内容结构完整，描述真实可信。", "risk_reason": "生成内容与原样本差异明显"}}"""


def _parse_eval_response(content: str) -> tuple[int, str, str, str] | None:
    """解析 AI 返回的评估 JSON，返回 (score, evaluation, risk, risk_reason) 或 None。"""
    content = content.strip()
    # 去除可能的代码块标记
    if content.startswith("```"):
        parts = content.split("\n", 1)
        content = parts[-1] if len(parts) > 1 else content
        if content.endswith("```"):
            content = content[:-3].strip()
        elif "```" in content:
            content = content.rsplit("```", 1)[0].strip()

    # 尝试提取 JSON 对象
    json_start = content.find("{")
    json_end = content.rfind("}")
    if json_start == -1 or json_end == -1:
        return None

    try:
        result = json.loads(content[json_start:json_end + 1])
    except json.JSONDecodeError:
        return None

    score = result.get("score", 0)
    # 确保分数在合理范围
    if not isinstance(score, (int, float)):
        return None
    score = max(0, min(100, int(score)))

    risk = str(result.get("risk", "low")).strip().lower()
    if risk not in ("low", "medium", "high"):
        risk = "low"

    evaluation = str(result.get("evaluation", "")).strip()
    if not evaluation:
        evaluation = "AI 模型评估完成"

    risk_reason = str(result.get("risk_reason", "")).strip()
    if not risk_reason:
        risk_reason = "AI 模型评估完成，请人工复核"

    return (score, evaluation, risk, risk_reason)


async def _ai_evaluate(
    generated: dict,
    sample: dict,
    source_type: str,
    model_cfg: ModelConfig,
    provider: str,
) -> tuple[int, str, str, str]:
    """调用真实 AI 模型对生成内容进行评分和污染风险评估。
    失败时自动回退到规则评估方法。
    
    Returns:
        (ai_score, ai_evaluation, contamination_risk, risk_reason)
    """
    eval_prompt = _build_eval_prompt(generated, sample, source_type)

    # 构造请求
    if provider == "anthropic":
        payload = {
            "model": model_cfg.model_name or "claude-3-5-sonnet-20241022",
            "messages": [{"role": "user", "content": eval_prompt}],
            "max_tokens": 500,
            "temperature": 0.3,  # 低温度保证评估一致性
        }
        headers = {
            "x-api-key": model_cfg.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
    else:
        payload = {
            "model": model_cfg.model_name or "default",
            "messages": [{"role": "user", "content": eval_prompt}],
            "max_tokens": 500,
            "temperature": 0.3,
        }
        headers = {
            "Authorization": f"Bearer {model_cfg.api_key}",
            "Content-Type": "application/json",
        }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(model_cfg.api_endpoint, json=payload, headers=headers)

        if resp.status_code != 200:
            raise Exception(f"AI evaluation API returned {resp.status_code}")

        body = resp.json()

        # 解析响应内容
        content = ""
        if provider == "anthropic":
            content_list = body.get("content", [])
            if isinstance(content_list, list):
                for item in content_list:
                    if isinstance(item, dict) and item.get("type") == "text":
                        content += item.get("text", "")
        else:
            choices = body.get("choices", [])
            if choices:
                msg = choices[0].get("message", {})
                content = msg.get("content", "") or ""

        if not content:
            raise Exception("AI evaluation returned empty content")

        # 解析 JSON 评分结果
        result = _parse_eval_response(content)
        if result:
            score, evaluation, risk, risk_reason = result
            # 用真实 AI 模型名称标记评估来源
            model_name = model_cfg.model_name or "AI"
            evaluation = f"[{model_name}] {evaluation}"
            return (score, evaluation, risk, risk_reason)

    except Exception:
        pass

    # 回退到规则评估
    score = _compute_ai_score(generated, source_type)
    eval_text, contam_risk, risk_reason = _self_evaluate(generated, sample, source_type)
    # 标记为规则回退评估
    eval_text = f"[规则回退] {eval_text}"
    return score, eval_text, contam_risk, risk_reason
