"""知识库相关模型"""
from sqlalchemy import String, Integer, Text, ForeignKey, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base
from models.user import gen_id


class FraudType(Base):
    __tablename__ = "fraud_types"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(100))  # 刷单返利诈骗
    short_name: Mapped[str] = mapped_column(String(50))  # 刷单
    emoji: Mapped[str] = mapped_column(String(10), default="")
    color: Mapped[str] = mapped_column(String(10), default="")
    risk_level: Mapped[str] = mapped_column(String(20))  # medium / high / critical
    description: Mapped[str] = mapped_column(Text, default="")
    characteristics: Mapped[str] = mapped_column(Text, default="")  # JSON array
    typical_script: Mapped[str] = mapped_column(Text, default="")  # JSON array
    red_flags: Mapped[str] = mapped_column(Text, default="")  # JSON array
    prevention: Mapped[str] = mapped_column(Text, default="")  # JSON array
    legal_reference: Mapped[str] = mapped_column(Text, default="")
    hotline: Mapped[str] = mapped_column(String(50), default="")
    keywords: Mapped[str] = mapped_column(Text, default="")  # JSON array
    response_templates: Mapped[str] = mapped_column(Text, default="")  # JSON array
    case_count: Mapped[int] = mapped_column(Integer, default=0)
    view_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="active")
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")


class FraudCase(Base):
    """真实案例"""
    __tablename__ = "fraud_cases"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    fraud_type_id: Mapped[str] = mapped_column(String(32), ForeignKey("fraud_types.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    summary: Mapped[str] = mapped_column(Text, default="")
    loss: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")


class Scenario(Base):
    """情景模拟"""
    __tablename__ = "scenarios"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    title: Mapped[str] = mapped_column(String(100))
    fraud_type_id: Mapped[str] = mapped_column(String(32), ForeignKey("fraud_types.id"), index=True)
    emoji: Mapped[str] = mapped_column(String(10), default="")
    difficulty: Mapped[str] = mapped_column(String(10))  # easy / medium / hard
    description: Mapped[str] = mapped_column(Text, default="")
    total_points: Mapped[int] = mapped_column(Integer, default=100)
    estimated_minutes: Mapped[int] = mapped_column(Integer, default=5)
    completion_message: Mapped[str] = mapped_column(Text, default="")
    play_count: Mapped[int] = mapped_column(Integer, default=0)
    complete_count: Mapped[int] = mapped_column(Integer, default=0)
    avg_score: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(20), default="active")
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")

    steps: Mapped[list["ScenarioStep"]] = relationship(back_populates="scenario", cascade="all, delete-orphan")


class ScenarioStep(Base):
    __tablename__ = "scenario_steps"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    scenario_id: Mapped[str] = mapped_column(String(32), ForeignKey("scenarios.id"), index=True)
    step_order: Mapped[int] = mapped_column(Integer)
    narrative: Mapped[str] = mapped_column(Text, default="")
    scammer_message: Mapped[str] = mapped_column(Text, default="")
    question: Mapped[str] = mapped_column(Text, default="")

    scenario: Mapped["Scenario"] = relationship(back_populates="steps")
    choices: Mapped[list["ScenarioChoice"]] = relationship(back_populates="step", cascade="all, delete-orphan")


class ScenarioChoice(Base):
    __tablename__ = "scenario_choices"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    step_id: Mapped[str] = mapped_column(String(32), ForeignKey("scenario_steps.id"), index=True)
    choice_label: Mapped[str] = mapped_column(String(5))  # A/B/C
    text: Mapped[str] = mapped_column(Text)
    is_correct: Mapped[int] = mapped_column(Integer, default=0)
    feedback: Mapped[str] = mapped_column(Text, default="")
    points: Mapped[int] = mapped_column(Integer, default=0)

    step: Mapped["ScenarioStep"] = relationship(back_populates="choices")


class RiskRule(Base):
    __tablename__ = "risk_rules"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    name: Mapped[str] = mapped_column(String(100))
    pattern: Mapped[str] = mapped_column(Text)  # 正则表达式
    level: Mapped[str] = mapped_column(String(20))  # low / medium / high / critical
    fraud_type: Mapped[str] = mapped_column(String(100), default="")
    intent_type: Mapped[str] = mapped_column(String(20), default="keyword")  # keyword / pattern / context
    message: Mapped[str] = mapped_column(Text, default="")  # 匹配后的提示消息
    status: Mapped[str] = mapped_column(String(20), default="active")
    hit_count: Mapped[int] = mapped_column(Integer, default=0)
    precision: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String(20), default="")


class KnowledgeArticle(Base):
    """知识文章"""
    __tablename__ = "knowledge_articles"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    title: Mapped[str] = mapped_column(String(200))
    fraud_type_id: Mapped[str] = mapped_column(String(32), ForeignKey("fraud_types.id"), nullable=True, index=True)
    content: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(50), default="")  # prevention / case / law / tips
    status: Mapped[str] = mapped_column(String(20), default="active")
    view_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")
