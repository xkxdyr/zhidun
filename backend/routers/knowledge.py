"""知识库、情景模拟、风险规则路由"""
import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from database import get_db
from models.knowledge import FraudType, FraudCase, Scenario, ScenarioStep, ScenarioChoice, RiskRule
from schemas import ApiResponse, FraudTypeInfo, ScenarioInfo

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


def _serialize_fraud_type(ft: FraudType, cases: list[dict] = None) -> dict:
    return {
        "id": ft.id,
        "name": ft.name,
        "short_name": ft.short_name,
        "emoji": ft.emoji,
        "color": ft.color,
        "risk_level": ft.risk_level,
        "description": ft.description,
        "characteristics": json.loads(ft.characteristics) if ft.characteristics else [],
        "typical_script": json.loads(ft.typical_script) if ft.typical_script else [],
        "red_flags": json.loads(ft.red_flags) if ft.red_flags else [],
        "prevention": json.loads(ft.prevention) if ft.prevention else [],
        "legal_reference": ft.legal_reference,
        "hotline": ft.hotline,
        "keywords": json.loads(ft.keywords) if ft.keywords else [],
        "response_templates": json.loads(ft.response_templates) if ft.response_templates else [],
        "cases": cases or [],
        "case_count": ft.case_count,
        "view_count": ft.view_count,
        "status": ft.status,
    }


@router.get("/fraud-types", response_model=ApiResponse)
async def get_fraud_types(
    status: str = Query("active"),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(FraudType).where(FraudType.status == status).order_by(FraudType.case_count.desc())
    )
    types = result.scalars().all()

    # 获取所有案例
    case_result = await db.execute(select(FraudCase))
    all_cases = case_result.scalars().all()
    cases_by_type: dict[str, list] = {}
    for c in all_cases:
        cases_by_type.setdefault(c.fraud_type_id, []).append({
            "id": c.id, "title": c.title, "summary": c.summary, "loss": c.loss
        })

    data = [_serialize_fraud_type(ft, cases_by_type.get(ft.id, [])) for ft in types]
    return ApiResponse(data=data)


@router.get("/fraud-types/{fraud_id}", response_model=ApiResponse)
async def get_fraud_type(fraud_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(FraudType).where(FraudType.id == fraud_id))
    ft = result.scalar_one_or_none()
    if not ft:
        raise HTTPException(status_code=404, detail="未找到该诈骗类型")

    # 更新浏览量
    ft.view_count = (ft.view_count or 0) + 1
    await db.commit()

    case_result = await db.execute(
        select(FraudCase).where(FraudCase.fraud_type_id == fraud_id)
    )
    cases = [{"id": c.id, "title": c.title, "summary": c.summary, "loss": c.loss}
             for c in case_result.scalars()]

    return ApiResponse(data=_serialize_fraud_type(ft, cases))


@router.get("/scenarios", response_model=ApiResponse)
async def get_scenarios(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Scenario).where(Scenario.status == "active")
    )
    scenarios = result.scalars().all()

    data = []
    for s in scenarios:
        # 获取步骤和选项
        step_result = await db.execute(
            select(ScenarioStep).where(ScenarioStep.scenario_id == s.id).order_by(ScenarioStep.step_order)
        )
        steps = step_result.scalars().all()

        steps_data = []
        for st in steps:
            choice_result = await db.execute(
                select(ScenarioChoice).where(ScenarioChoice.step_id == st.id)
            )
            choices = [{"id": c.id, "choice_label": c.choice_label, "text": c.text,
                        "is_correct": bool(c.is_correct), "feedback": c.feedback, "points": c.points}
                       for c in choice_result.scalars()]

            steps_data.append({
                "id": st.id, "step_order": st.step_order,
                "narrative": st.narrative, "scammer_message": st.scammer_message or "",
                "question": st.question, "choices": choices,
            })

        data.append({
            "id": s.id, "title": s.title, "fraud_type_id": s.fraud_type_id,
            "emoji": s.emoji, "difficulty": s.difficulty, "description": s.description,
            "total_points": s.total_points, "estimated_minutes": s.estimated_minutes,
            "completion_message": s.completion_message, "steps": steps_data,
            "play_count": s.play_count, "complete_count": s.complete_count,
            "avg_score": s.avg_score,
        })

    return ApiResponse(data=data)


@router.get("/scenarios/{scenario_id}", response_model=ApiResponse)
async def get_scenario_detail(
    scenario_id: str,
    db: AsyncSession = Depends(get_db)
):
    """获取单个情景模拟详情（含所有步骤和选项）"""
    result = await db.execute(
        select(Scenario).where(Scenario.id == scenario_id, Scenario.status == "active")
    )
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="情景模拟不存在或已下架")

    step_result = await db.execute(
        select(ScenarioStep)
        .where(ScenarioStep.scenario_id == s.id)
        .order_by(ScenarioStep.step_order)
    )
    steps = step_result.scalars().all()

    steps_data = []
    for st in steps:
        choice_result = await db.execute(
            select(ScenarioChoice).where(ScenarioChoice.step_id == st.id)
        )
        choices = [
            {
                "id": c.id, "choice_label": c.choice_label, "text": c.text,
                "is_correct": bool(c.is_correct), "feedback": c.feedback,
                "points": c.points,
            }
            for c in choice_result.scalars()
        ]
        steps_data.append({
            "id": st.id, "step_order": st.step_order,
            "narrative": st.narrative,
            "scammer_message": st.scammer_message or "",
            "question": st.question, "choices": choices,
        })

    data = {
        "id": s.id, "title": s.title, "fraud_type_id": s.fraud_type_id,
        "emoji": s.emoji, "difficulty": s.difficulty, "description": s.description,
        "total_points": s.total_points, "estimated_minutes": s.estimated_minutes,
        "completion_message": s.completion_message, "steps": steps_data,
        "play_count": s.play_count, "complete_count": s.complete_count,
        "avg_score": s.avg_score,
    }
    return ApiResponse(data=data)


@router.get("/risk-rules", response_model=ApiResponse)
async def get_risk_rules(
    status: str = Query("active"),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(RiskRule).where(RiskRule.status == "active").order_by(RiskRule.hit_count.desc())
    )
    rules = [{"id": r.id, "name": r.name, "pattern": r.pattern, "level": r.level,
              "fraud_type": r.fraud_type, "intent_type": r.intent_type,
              "message": r.message, "status": r.status,
              "hit_count": r.hit_count, "precision": r.precision, "created_at": r.created_at}
             for r in result.scalars()]
    return ApiResponse(data=rules)
