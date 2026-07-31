"""AI相关模型"""
from sqlalchemy import String, Integer, Text, Float, Boolean
from sqlalchemy.orm import Mapped, mapped_column
from database import Base
from models.user import gen_id


class ModelConfig(Base):
    __tablename__ = "model_configs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    name: Mapped[str] = mapped_column(String(100))
    provider: Mapped[str] = mapped_column(String(50))  # openai / ollama / qwen / glm / deepseek / hunyuan / custom
    model_name: Mapped[str] = mapped_column(String(100))
    api_endpoint: Mapped[str] = mapped_column(String(500), default="")
    api_key: Mapped[str] = mapped_column(String(200), default="")
    temperature: Mapped[float] = mapped_column(Float, default=0.7)
    max_tokens: Mapped[int] = mapped_column(Integer, default=4096)
    top_p: Mapped[float] = mapped_column(Float, default=0.9)
    status: Mapped[str] = mapped_column(String(20), default="disconnected")  # connected / disconnected / error
    is_default: Mapped[int] = mapped_column(Integer, default=0)
    supports_vision: Mapped[int] = mapped_column(Integer, default=0)  # 支持图片识别
    supports_audio: Mapped[int] = mapped_column(Integer, default=0)   # 支持语音识别
    applicable_scenarios: Mapped[str] = mapped_column(Text, default="")  # 适用场景，JSON数组: ["反诈劝阻","知识问答"]
    enabled_features: Mapped[str] = mapped_column(Text, default="")  # JSON array
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")
    last_test_at: Mapped[str] = mapped_column(String(20), default="")
    response_time: Mapped[int] = mapped_column(Integer, default=0)
    weight: Mapped[int] = mapped_column(Integer, default=100)  # 使用权重 0-1000
    auto_adjust: Mapped[int] = mapped_column(Integer, default=0)  # 是否自动调整权重: 0=否 1=是


class PromptTemplate(Base):
    __tablename__ = "prompt_templates"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    name: Mapped[str] = mapped_column(String(100))
    scenario: Mapped[str] = mapped_column(String(50))  # 反诈劝阻 / 知识问答 / 风险研判 / 情景模拟 / 举报处理 / 情感分析
    description: Mapped[str] = mapped_column(Text, default="")
    system_prompt: Mapped[str] = mapped_column(Text, default="")
    temperature: Mapped[float] = mapped_column(Float, default=0.7)
    max_tokens: Mapped[int] = mapped_column(Integer, default=2048)
    status: Mapped[str] = mapped_column(String(20), default="active")
    use_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")


class ModelCallLog(Base):
    __tablename__ = "model_call_logs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    model_id: Mapped[str] = mapped_column(String(32), default="")
    model_name: Mapped[str] = mapped_column(String(100), default="")
    prompt_template_id: Mapped[str] = mapped_column(String(32), default="")
    scenario: Mapped[str] = mapped_column(String(50), default="")
    input_preview: Mapped[str] = mapped_column(Text, default="")
    output_preview: Mapped[str] = mapped_column(Text, default="")
    tokens_used: Mapped[int] = mapped_column(Integer, default=0)
    response_time: Mapped[int] = mapped_column(Integer, default=0)
    success: Mapped[int] = mapped_column(Integer, default=1)
    error_message: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")


class SentimentRecord(Base):
    __tablename__ = "sentiment_records"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(32), default="")
    username: Mapped[str] = mapped_column(String(50), default="")
    session_id: Mapped[str] = mapped_column(String(32), default="")
    label: Mapped[str] = mapped_column(String(20))  # positive / negative / neutral / anxious / angry / confused
    confidence: Mapped[float] = mapped_column(Float, default=0)
    keywords: Mapped[str] = mapped_column(Text, default="")  # JSON array
    text_preview: Mapped[str] = mapped_column(Text, default="")
    advice: Mapped[str] = mapped_column(Text, default="")
    risk_level: Mapped[str] = mapped_column(String(20), default="low")
    created_at: Mapped[str] = mapped_column(String(20), default="")


class SelfLearnTask(Base):
    __tablename__ = "self_learn_tasks"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    name: Mapped[str] = mapped_column(String(100))
    model_id: Mapped[str] = mapped_column(String(32), default="")
    model_name: Mapped[str] = mapped_column(String(100), default="")
    source_types: Mapped[str] = mapped_column(Text, default="")  # JSON array
    source_filter: Mapped[str] = mapped_column(String(100), default="")
    generation_count: Mapped[int] = mapped_column(Integer, default=0)
    temperature: Mapped[float] = mapped_column(Float, default=0.7)
    top_p: Mapped[float] = mapped_column(Float, default=0.9)
    status: Mapped[str] = mapped_column(String(20), default="idle")  # idle / running / paused / completed
    enabled: Mapped[int] = mapped_column(Integer, default=0)
    version: Mapped[str] = mapped_column(String(20), default="v1.0")
    total_generated: Mapped[int] = mapped_column(Integer, default=0)
    total_reviewed: Mapped[int] = mapped_column(Integer, default=0)
    total_approved: Mapped[int] = mapped_column(Integer, default=0)
    total_rejected: Mapped[int] = mapped_column(Integer, default=0)
    error_message: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")
    started_at: Mapped[str] = mapped_column(String(20), default="")
    completed_at: Mapped[str] = mapped_column(String(20), default="")


class SelfLearnReview(Base):
    __tablename__ = "self_learn_reviews"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    task_id: Mapped[str] = mapped_column(String(32), default="")
    task_name: Mapped[str] = mapped_column(String(100), default="")
    version: Mapped[str] = mapped_column(String(20), default="")
    source_ids: Mapped[str] = mapped_column(Text, default="")  # JSON array
    source_names: Mapped[str] = mapped_column(Text, default="")  # JSON array
    generated_type: Mapped[str] = mapped_column(String(30))  # fraud_case / script / risk_rule / knowledge
    generated_data: Mapped[str] = mapped_column(Text, default="")  # JSON
    original_data: Mapped[str] = mapped_column(Text, default="")  # JSON
    ai_score: Mapped[int] = mapped_column(Integer, default=0)
    ai_evaluation: Mapped[str] = mapped_column(Text, default="")
    contamination_risk: Mapped[str] = mapped_column(String(20), default="low")
    risk_reason: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending / approved / rejected / modified
    reviewed_by: Mapped[str] = mapped_column(String(50), default="")
    reviewed_at: Mapped[str] = mapped_column(String(20), default="")
    review_comment: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")


class SelfLearnMaterial(Base):
    __tablename__ = "self_learn_materials"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    review_item_id: Mapped[str] = mapped_column(String(32), default="")
    version: Mapped[str] = mapped_column(String(20), default="")
    type: Mapped[str] = mapped_column(String(30))
    content: Mapped[str] = mapped_column(Text, default="")  # JSON
    source_task_id: Mapped[str] = mapped_column(String(32), default="")
    source_task_name: Mapped[str] = mapped_column(String(100), default="")
    source_version: Mapped[str] = mapped_column(String(20), default="")
    merged_to: Mapped[str] = mapped_column(String(50), default="")
    merged_at: Mapped[str] = mapped_column(String(20), default="")
    merged_by: Mapped[str] = mapped_column(String(50), default="")
    is_active: Mapped[int] = mapped_column(Integer, default=1)
    rollback_version: Mapped[str] = mapped_column(String(20), default="")
    fingerprint: Mapped[str] = mapped_column(String(50), default="")
