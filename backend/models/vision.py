"""视觉竞赛模块 — VisionResult 模型（人脸安全检测）"""
from sqlalchemy import String, Integer, Float, Text, Boolean
from sqlalchemy.orm import Mapped, mapped_column
from database import Base
from models.user import gen_id


class VisionResult(Base):
    __tablename__ = "vision_results"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(64), default="default")     # 用户隔离
    filename: Mapped[str] = mapped_column(String(200), default="")
    filepath: Mapped[str] = mapped_column(String(500), default="")          # uploads/vision_screenshots/xxx.jpg
    predicted_class: Mapped[int] = mapped_column(Integer, default=0)        # 0=无人 1=单人(安全) 2=多人(危险)
    predicted_label: Mapped[str] = mapped_column(String(100), default="")
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    inference_time_ms: Mapped[float] = mapped_column(Float, default=0.0)
    # ── 人脸专用字段 ──
    face_count: Mapped[int] = mapped_column(Integer, default=0)             # 检测到的人脸数量
    face_bboxes_json: Mapped[str] = mapped_column(Text, default="[]")       # 人脸框 JSON
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)       # 是否通过身份验证
    verified_confidence: Mapped[float] = mapped_column(Float, default=0.0)  # 验证置信度
    expert_judgment: Mapped[str] = mapped_column(String(20), default="")    # "" / "correct" / "incorrect"
    created_at: Mapped[str] = mapped_column(String(20), default="")
