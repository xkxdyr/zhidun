"""交互相关模型"""
from sqlalchemy import String, Integer, Text, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base
from models.user import gen_id


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id"), index=True)
    started_at: Mapped[str] = mapped_column(String(20), default="")
    ended_at: Mapped[str] = mapped_column(String(20), default="")
    risk_level: Mapped[str] = mapped_column(String(20), default="none")
    message_count: Mapped[int] = mapped_column(Integer, default=0)
    last_message: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="active")  # active / ended

    messages: Mapped[list["ChatMessage"]] = relationship(back_populates="session", cascade="all, delete-orphan")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    session_id: Mapped[str] = mapped_column(String(32), ForeignKey("chat_sessions.id"), index=True)
    role: Mapped[str] = mapped_column(String(10))  # user / bot
    type: Mapped[str] = mapped_column(String(10), default="text")  # text / image / voice
    text: Mapped[str] = mapped_column(Text, default="")
    risk_level: Mapped[str] = mapped_column(String(20), default="none")
    detected_fraud_type: Mapped[str] = mapped_column(String(100), default="")
    image_url: Mapped[str] = mapped_column(Text, default="")
    voice_url: Mapped[str] = mapped_column(Text, default="")
    voice_duration: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String(20), default="")

    session: Mapped["ChatSession"] = relationship(back_populates="messages")


class RiskDetection(Base):
    __tablename__ = "risk_detections"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id"), index=True)
    content: Mapped[str] = mapped_column(Text, default="")
    risk_level: Mapped[str] = mapped_column(String(20))  # low / medium / high / critical
    fraud_type_id: Mapped[str] = mapped_column(String(32), default="")
    fraud_type_name: Mapped[str] = mapped_column(String(100), default="")
    action: Mapped[str] = mapped_column(String(20), default="logged")  # blocked / warned / logged / manual_review
    detail: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="active")
    detected_at: Mapped[str] = mapped_column(String(20), default="")


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(20))  # fraud / harassment / spam / phishing / other
    content: Mapped[str] = mapped_column(Text, default="")
    url: Mapped[str] = mapped_column(String(500), default="")
    contact: Mapped[str] = mapped_column(String(100), default="")
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending / processing / resolved / rejected
    result: Mapped[str] = mapped_column(Text, default="")
    handler_id: Mapped[str] = mapped_column(String(32), default="")
    handler_name: Mapped[str] = mapped_column(String(50), default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")
    processed_at: Mapped[str] = mapped_column(String(20), default="")


class Blacklist(Base):
    __tablename__ = "blacklists"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    type: Mapped[str] = mapped_column(String(20))  # url / phone / account
    value: Mapped[str] = mapped_column(String(200))
    reason: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(String(50), default="")
    status: Mapped[str] = mapped_column(String(20), default="active")
    hit_count: Mapped[int] = mapped_column(Integer, default=0)
    last_hit_at: Mapped[str] = mapped_column(String(20), default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")
