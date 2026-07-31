"""视觉竞赛模块 — 人脸安全检测路由（11 个接口）"""
import os
import json
import uuid
import logging
from datetime import datetime, timezone
from pydantic import BaseModel, ConfigDict
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from database import get_db
from models.vision import VisionResult
from schemas import ApiResponse
from services.face_engine import get_face_engine
from services.vision_engine import get_vision_engine, list_onnx_models
from services.vision_report import get_report

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/vision", tags=["vision"])

# 截图保存目录
_SCREENSHOTS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads", "vision_screenshots")
os.makedirs(_SCREENSHOTS_DIR, exist_ok=True)

# ========== Schemas ==========

class FaceBbox(BaseModel):
    bbox: list[int] = []          # [x1, y1, x2, y2]
    confidence: float = 0.0

class InferResult(BaseModel):
    id: str = ""
    face_count: int = 0
    faces: list[FaceBbox] = []
    safety_label: str = ""         # "无人" / "单人(安全)" / "多人(危险)"
    safety_class: int = 0          # 0=无人 1=单人安全 2=多人危险
    is_safe: bool = False
    is_verified: bool = False
    verified_confidence: float = 0.0
    confidence: float = 0.0        # 整体置信度（取人脸检测最高值）
    inference_time_ms: float = 0.0
    filename: str = ""
    # ONNX 双引擎模式字段
    onnx_class: int = -1           # -1 表示未启用 ONNX
    onnx_label: str = ""
    onnx_confidence: float = 0.0
    engine_mode: str = "dnn"       # "dnn" | "onnx_dual"
    onnx_override: bool = False    # ONNX 推理被 DNN 人脸数覆盖

class ScreenshotItem(BaseModel):
    id: str
    filename: str
    filepath: str = ""
    predicted_class: int = 0
    predicted_label: str = ""
    confidence: float = 0.0
    inference_time_ms: float = 0.0
    face_count: int = 0
    face_bboxes_json: str = "[]"
    is_verified: bool = False
    verified_confidence: float = 0.0
    expert_judgment: str = ""
    created_at: str = ""

class ScreenshotList(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    items: list[ScreenshotItem]
    total: int
    model_label: str = ""

class ExpertJudgmentRequest(BaseModel):
    judgment: str  # "correct" | "incorrect"

class ExpertSummary(BaseModel):
    total: int
    judged: int
    correct: int
    incorrect: int
    score: float
    max_score: float = 35.0
    details: list = []


# ========== 辅助函数 ==========

def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

def _gen_id() -> str:
    return uuid.uuid4().hex[:12]

def _model_to_schema(m: VisionResult) -> ScreenshotItem:
    return ScreenshotItem(
        id=m.id,
        filename=m.filename,
        filepath=m.filepath,
        predicted_class=m.predicted_class,
        predicted_label=m.predicted_label,
        confidence=m.confidence,
        inference_time_ms=m.inference_time_ms,
        face_count=getattr(m, 'face_count', 0),
        face_bboxes_json=getattr(m, 'face_bboxes_json', '[]'),
        is_verified=bool(getattr(m, 'is_verified', False)),
        verified_confidence=float(getattr(m, 'verified_confidence', 0.0)),
        expert_judgment=m.expert_judgment,
        created_at=m.created_at,
    )


def _build_onnx_result(face_engine, onnx_engine, image_bytes: bytes, user_id: str) -> dict:
    """use_onnx=True 时构造结果。

    - 检测模型 (YOLO): ONNX 直接输出目标框，作为人脸框映射到安全判定
    - 分类模型: 原有 ONNX CNN 分类 + DNN 人脸检测 双引擎逻辑
    """
    onnx_result = onnx_engine.infer(image_bytes)

    if onnx_engine.task == "detection":
        boxes = onnx_result.get("boxes", [])
        face_count = len(boxes)
        if face_count >= 2:
            safety_label, safety_class, is_safe = "多人(危险)", 2, False
        elif face_count == 1:
            safety_label, safety_class, is_safe = "单人(安全)", 1, True
        else:
            safety_label, safety_class, is_safe = "无人", 0, False
        return {
            "face_count": face_count,
            "faces": boxes,
            "safety_label": safety_label,
            "safety_class": safety_class,
            "is_safe": is_safe,
            "is_verified": False,
            "verified_confidence": 0.0,
            "confidence": onnx_result.get("confidence", 0.0),
            "inference_time_ms": onnx_result.get("inference_time_ms", 0.0),
            "onnx_class": safety_class,
            "onnx_label": "face" if face_count > 0 else "none",
            "onnx_confidence": onnx_result.get("confidence", 0.0),
            "engine_mode": "onnx_detect",
            "onnx_override": False,
            "model": onnx_engine.model_name,
            "framework": f"ONNX 检测 ({onnx_engine.model_name})",
        }

    # ── 分类双引擎: ONNX CNN 分类 + DNN 人脸检测 ──
    dnn_result = face_engine.detect(image_bytes, user_id)
    onnx_class = onnx_result["predicted_class"]
    onnx_label = onnx_result["predicted_label"]
    onnx_conf = onnx_result["confidence"]

    # DNN 人脸数 → 期望分类 (0→无人, 1→单人安全, >=2→多人危险)
    dnn_face_count = dnn_result["face_count"]
    dnn_expected_class = 0 if dnn_face_count == 0 else (1 if dnn_face_count == 1 else 2)

    # 一致性校验: DNN 人脸检测器专门计数，冲突时以 DNN 为准
    onnx_override = (onnx_class != dnn_expected_class)
    if onnx_override:
        logger.warning(
            f"ONNX/DNN 不一致: ONNX预测 class={onnx_class}({onnx_label}) "
            f"但 DNN 检测到 {dnn_face_count} 张人脸(期望 class={dnn_expected_class})，以 DNN 为准"
        )
        final_class = dnn_expected_class
        final_label = dnn_result["safety_label"]
        final_is_safe = dnn_result["is_safe"]
        final_confidence = dnn_result["confidence"]
    else:
        final_class = onnx_class
        final_label = onnx_label
        final_is_safe = (onnx_class == 1)
        final_confidence = onnx_conf

    result = dict(dnn_result)  # 保留 DNN 的 face_count/faces/is_verified 等
    result["safety_class"] = final_class
    result["safety_label"] = final_label
    result["is_safe"] = final_is_safe
    result["confidence"] = final_confidence
    result["onnx_class"] = onnx_class
    result["onnx_label"] = onnx_label
    result["onnx_confidence"] = onnx_conf
    result["engine_mode"] = "onnx_dual"
    result["onnx_override"] = onnx_override
    return result


# ========== 1. 可用 ONNX 模型列表 ==========

@router.get("/models", response_model=ApiResponse)
def list_models():
    """列出 vision_models/ 下所有可用的 ONNX 模型"""
    models = list_onnx_models()
    return ApiResponse(data={
        "models": models,
        "total": len(models),
        "hint": "将新模型放入 vision_models/{模型名}/model.onnx + labels.json 即可自动识别",
    })


# ========== 2. 模型元信息 ==========

@router.get("/model-info")
def model_info(user_id: str = "default"):
    engine = get_face_engine()
    onnx_engine = get_vision_engine()
    available_models = list_onnx_models()
    return ApiResponse(data={
        "model_name": "face_safety_detector",
        "labels": ["无人", "单人(安全)", "多人(危险)"],
        "num_classes": 3,
        "task": "face_safety_detection",
        "framework": "OpenCV DNN ResNet-10 SSD (Deep Learning Vision Model)",
        "mock_mode": False,
        "has_registered_face": engine.has_registered_face(user_id),
        "onnx_available": not onnx_engine.mock,
        "onnx_model": "MobileNetV3-Small" if not onnx_engine.mock else None,
        "onnx_labels": onnx_engine.labels,
        "available_onnx_models": [m["name"] for m in available_models],
    })


# ========== 2. 人脸注册 ==========

@router.post("/face-register", response_model=ApiResponse)
async def face_register(
    file: UploadFile = File(...),
    user_id: str = Form("default"),
):
    """注册用户人脸（用于身份验证，按 user_id 隔离）"""
    try:
        image_bytes = await file.read()
        engine = get_face_engine()
        result = engine.register_face(image_bytes, user_id)
        if result["success"]:
            return ApiResponse(data=result)
        else:
            raise HTTPException(status_code=400, detail=result.get("error", "注册失败"))
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"人脸注册失败: {e}")
        raise HTTPException(status_code=500, detail=f"注册失败: {str(e)[:200]}")


# ========== 3. 单帧推理（人脸安全检测） ==========

@router.post("/infer", response_model=ApiResponse)
async def infer(
    file: UploadFile = File(...),
    user_id: str = Form("default"),
    use_onnx: bool = Form(False),
    model: str = Form("default"),
):
    """上传单帧图片进行人脸安全检测（按 user_id 验证身份）
    
    - model: 可选，指定 ONNX 模型名（默认 "default"），仅在 use_onnx=true 时生效
    """
    try:
        image_bytes = await file.read()
        face_engine = get_face_engine()

        if use_onnx:
            # ── ONNX 模式: 检测模型直接出框 / 分类模型走双引擎 ──
            onnx_engine = get_vision_engine(model_name=model)
            result = _build_onnx_result(face_engine, onnx_engine, image_bytes, user_id)
            result["id"] = _gen_id()
            result["filename"] = file.filename or "unknown.jpg"
            return ApiResponse(data=result)
        else:
            # ── 单引擎模式: 仅 DNN 检测 ──
            result = face_engine.detect(image_bytes, user_id)
            if result["faces"]:
                result["confidence"] = max(f["confidence"] for f in result["faces"])
            else:
                result["confidence"] = 1.0
            result["onnx_class"] = -1
            result["onnx_label"] = ""
            result["onnx_confidence"] = 0.0
            result["engine_mode"] = "dnn"

        result["id"] = _gen_id()
        result["filename"] = file.filename or "unknown.jpg"
        return ApiResponse(data=result)
    except Exception as e:
        logger.error(f"推理失败: {e}")
        raise HTTPException(status_code=500, detail=f"推理失败: {str(e)[:200]}")


# ========== 4. 带标注的推理图片 ==========

@router.post("/annotated-infer", response_model=ApiResponse)
async def annotated_infer(
    file: UploadFile = File(...),
    user_id: str = Form("default"),
    use_onnx: bool = Form(False),
    model: str = Form("default"),
):
    """上传图片进行检测，返回带标注框的 base64 图片
    
    - model: 可选，指定 ONNX 模型名（默认 "default"），仅在 use_onnx=true 时生效
    """
    try:
        image_bytes = await file.read()
        face_engine = get_face_engine()

        if use_onnx:
            # ── ONNX 模式: 检测模型直接出框 / 分类模型走双引擎 ──
            onnx_engine = get_vision_engine(model_name=model)
            result = _build_onnx_result(face_engine, onnx_engine, image_bytes, user_id)
        else:
            result = face_engine.detect(image_bytes, user_id)
            if result["faces"]:
                result["confidence"] = max(f["confidence"] for f in result["faces"])
            else:
                result["confidence"] = 1.0
            result["onnx_class"] = -1
            result["onnx_label"] = ""
            result["onnx_confidence"] = 0.0
            result["engine_mode"] = "dnn"

        annotated_bytes = face_engine.draw_annotations(image_bytes, result)

        import base64
        b64 = base64.b64encode(annotated_bytes).decode("utf-8")
        result["annotated_image_base64"] = f"data:image/jpeg;base64,{b64}"

        return ApiResponse(data=result)
    except Exception as e:
        logger.error(f"标注推理失败: {e}")
        raise HTTPException(status_code=500, detail=f"标注推理失败: {str(e)[:200]}")


# ========== 5. 保存截图 ==========

@router.post("/screenshots", response_model=ApiResponse)
async def save_screenshot(
    file: UploadFile = File(...),
    predicted_class: int = Form(0),
    predicted_label: str = Form(""),
    confidence: float = Form(0.0),
    inference_time_ms: float = Form(0.0),
    face_count: int = Form(0),
    face_bboxes_json: str = Form("[]"),
    is_verified: bool = Form(False),
    verified_confidence: float = Form(0.0),
    user_id: str = Form("default"),
    db: AsyncSession = Depends(get_db),
):
    """保存推理截图到数据库（按 user_id 隔离）"""
    try:
        contents = await file.read()
        ext = os.path.splitext(file.filename or "capture.jpg")[1] or ".jpg"
        uid = _gen_id()
        filename = f"vision_{uid}{ext}"
        filepath = os.path.join(_SCREENSHOTS_DIR, filename)
        with open(filepath, "wb") as f:
            f.write(contents)

        record = VisionResult(
            user_id=user_id,
            filename=filename,
            filepath=f"vision_screenshots/{filename}",
            predicted_class=predicted_class,
            predicted_label=predicted_label,
            confidence=round(confidence, 4),
            inference_time_ms=round(inference_time_ms, 1),
            face_count=face_count,
            face_bboxes_json=face_bboxes_json,
            is_verified=is_verified,
            verified_confidence=round(verified_confidence, 4),
            created_at=_now(),
        )
        db.add(record)
        await db.commit()

        return ApiResponse(data={"id": record.id, "filename": filename})
    except Exception as e:
        logger.error(f"保存截图失败: {e}")
        raise HTTPException(status_code=500, detail=f"保存截图失败: {str(e)[:200]}")


# ========== 6. 截图列表 ==========

@router.get("/screenshots", response_model=ApiResponse)
async def list_screenshots(
    user_id: str = "default",
    db: AsyncSession = Depends(get_db),
):
    """获取当前用户的截图列表（按 user_id 隔离）"""
    result = await db.execute(
        select(VisionResult)
        .where(VisionResult.user_id == user_id)
        .order_by(VisionResult.created_at.desc())
    )
    items = result.scalars().all()

    return ApiResponse(data=ScreenshotList(
        items=[_model_to_schema(m) for m in items],
        total=len(items),
        model_label="单人(安全)",
    ).model_dump())


# ========== 5. 单张详情 ==========

@router.get("/screenshots/{sid}", response_model=ApiResponse)
async def get_screenshot(sid: str, db: AsyncSession = Depends(get_db)):
    """获取单张截图详情"""
    result = await db.execute(select(VisionResult).where(VisionResult.id == sid))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="截图不存在")
    return ApiResponse(data=_model_to_schema(item).model_dump())


# ========== 6. 清空全部 ==========

@router.delete("/screenshots", response_model=ApiResponse)
async def clear_screenshots(
    user_id: str = "default",
    db: AsyncSession = Depends(get_db),
):
    """清空当前用户的全部截图记录和文件（按 user_id 隔离）"""
    result = await db.execute(
        select(func.count(VisionResult.id)).where(VisionResult.user_id == user_id)
    )
    count = result.scalar() or 0

    items = (await db.execute(
        select(VisionResult).where(VisionResult.user_id == user_id)
    )).scalars().all()
    for item in items:
        fpath = os.path.join(os.path.dirname(_SCREENSHOTS_DIR), item.filepath) if item.filepath else ""
        if fpath and os.path.exists(fpath):
            try:
                os.remove(fpath)
            except Exception:
                pass
        await db.delete(item)
    await db.commit()

    return ApiResponse(data={"deleted_count": count})


# ========== 7. 更新专家判定 ==========

@router.put("/expert-score/{sid}", response_model=ApiResponse)
async def update_expert_score(sid: str, req: ExpertJudgmentRequest, db: AsyncSession = Depends(get_db)):
    """更新专家对某张截图的判定"""
    if req.judgment not in ("correct", "incorrect"):
        raise HTTPException(status_code=400, detail="判定值必须为 correct 或 incorrect")

    result = await db.execute(select(VisionResult).where(VisionResult.id == sid))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="截图不存在")

    item.expert_judgment = req.judgment
    await db.commit()

    return ApiResponse(data=_model_to_schema(item).model_dump())


# ========== 8. 评分汇总 ==========

@router.get("/expert-summary", response_model=ApiResponse)
async def expert_summary(
    user_id: str = "default",
    db: AsyncSession = Depends(get_db),
):
    """获取专家评分汇总（按 user_id 隔离）"""
    result = await db.execute(
        select(VisionResult).where(VisionResult.user_id == user_id)
    )
    items = result.scalars().all()

    total = len(items)
    judged = 0
    correct = 0
    incorrect = 0
    details = []

    for m in items:
        detail = {
            "id": m.id,
            "filename": m.filename,
            "predicted_label": m.predicted_label,
            "confidence": m.confidence,
            "judgment": m.expert_judgment,
        }
        details.append(detail)
        if m.expert_judgment == "correct":
            correct += 1
            judged += 1
        elif m.expert_judgment == "incorrect":
            incorrect += 1
            judged += 1

    score = round(correct * 1.75, 2)

    return ApiResponse(data=ExpertSummary(
        total=total,
        judged=judged,
        correct=correct,
        incorrect=incorrect,
        score=min(score, 35.0),
        max_score=35.0,
        details=details,
    ).model_dump())


# ========== 9. 评估报告 ==========

@router.get("/report", response_model=ApiResponse)
async def report():
    """获取模型评估报告"""
    data = get_report()
    return ApiResponse(data=data)
