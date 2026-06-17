"""用户相关模型"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Integer, Float, DateTime, ForeignKey, Boolean, Text, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base


def gen_id() -> str:
    return uuid.uuid4().hex[:12]


def now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    nickname: Mapped[str] = mapped_column(String(50), default="")
    password_hash: Mapped[str] = mapped_column(String(128))
    avatar: Mapped[str] = mapped_column(String(256), default="")
    phone: Mapped[str] = mapped_column(String(20), default="")
    email: Mapped[str] = mapped_column(String(100), default="")
    role: Mapped[str] = mapped_column(String(20), default="user")  # user / admin / super_admin
    status: Mapped[str] = mapped_column(String(20), default="active")  # active / inactive / banned
    points: Mapped[int] = mapped_column(Integer, default=0)
    level: Mapped[int] = mapped_column(Integer, default=1)
    completed_scenarios: Mapped[str] = mapped_column(Text, default="")  # JSON list of scenario IDs
    reported_items: Mapped[int] = mapped_column(Integer, default=0)
    chat_messages_count: Mapped[int] = mapped_column(Integer, default=0)
    knowledge_viewed: Mapped[str] = mapped_column(Text, default="")  # JSON list of fraud type IDs
    ref_code: Mapped[str] = mapped_column(String(20), default="", index=True)  # 个人邀请码
    referrer_id: Mapped[str] = mapped_column(String(32), default="")  # 邀请人ID
    invite_count: Mapped[int] = mapped_column(Integer, default=0)  # 成功邀请人数
    streak_days: Mapped[int] = mapped_column(Integer, default=0)
    last_active_at: Mapped[str] = mapped_column(String(20), default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")
    last_login_at: Mapped[str] = mapped_column(String(20), default="")

    user_badges: Mapped[list["UserBadge"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    points_records: Mapped[list["PointsRecord"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    exchange_records: Mapped[list["ExchangeRecord"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Badge(Base):
    __tablename__ = "badges"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(50))
    description: Mapped[str] = mapped_column(Text, default="")
    emoji: Mapped[str] = mapped_column(String(10), default="")
    condition_type: Mapped[str] = mapped_column(String(30), default="")  # first_chat / first_scenario / all_scenarios / etc.
    condition_value: Mapped[str] = mapped_column(String(50), default="")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class UserBadge(Base):
    __tablename__ = "user_badges"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id"), index=True)
    badge_id: Mapped[str] = mapped_column(String(32), ForeignKey("badges.id"))
    unlocked_at: Mapped[str] = mapped_column(String(20), default="")

    user: Mapped["User"] = relationship(back_populates="user_badges")
    badge: Mapped["Badge"] = relationship()


class PointsRecord(Base):
    __tablename__ = "points_records"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id"), index=True)
    amount: Mapped[int] = mapped_column(Integer)
    type: Mapped[str] = mapped_column(String(20))  # earn / spend / bonus / penalty
    description: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")

    user: Mapped["User"] = relationship(back_populates="points_records")


class Campus(Base):
    """校园/组织"""
    __tablename__ = "campuses"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    name: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    description: Mapped[str] = mapped_column(String(500), default="")
    cover_color: Mapped[str] = mapped_column(String(20), default="#4F6EF7")
    created_by: Mapped[str] = mapped_column(String(32), default="")
    member_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active / inactive
    created_at: Mapped[str] = mapped_column(String(20), default="")

    members: Mapped[list["CampusMember"]] = relationship(back_populates="campus", cascade="all, delete-orphan")


class CampusMember(Base):
    """校园成员"""
    __tablename__ = "campus_members"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    campus_id: Mapped[str] = mapped_column(String(32), ForeignKey("campuses.id"), index=True)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id"), index=True)
    joined_at: Mapped[str] = mapped_column(String(20), default="")

    campus: Mapped["Campus"] = relationship(back_populates="members")
    user: Mapped["User"] = relationship()
