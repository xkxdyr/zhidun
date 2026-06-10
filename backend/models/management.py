"""管理相关模型"""
from sqlalchemy import String, Integer, Text, Boolean, Float
from sqlalchemy.orm import Mapped, mapped_column
from database import Base
from models.user import gen_id


class OperationLog(Base):
    __tablename__ = "operation_logs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    operator_id: Mapped[str] = mapped_column(String(32), default="")
    operator_name: Mapped[str] = mapped_column(String(50), default="")
    action: Mapped[str] = mapped_column(String(50))
    target: Mapped[str] = mapped_column(String(100), default="")
    detail: Mapped[str] = mapped_column(Text, default="")
    ip: Mapped[str] = mapped_column(String(50), default="")
    created_at: Mapped[str] = mapped_column(String(20), default="")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(50), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")


class DictItem(Base):
    __tablename__ = "dict_items"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    category: Mapped[str] = mapped_column(String(50))
    label: Mapped[str] = mapped_column(String(100))
    value: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text, default="")
    color: Mapped[str] = mapped_column(String(10), default="")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Activity(Base):
    __tablename__ = "activities"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    name: Mapped[str] = mapped_column(String(100))
    type: Mapped[str] = mapped_column(String(20))  # online / offline / reward / campaign
    status: Mapped[str] = mapped_column(String(20), default="draft")  # draft / upcoming / active / ended / cancelled
    description: Mapped[str] = mapped_column(Text, default="")
    cover_color: Mapped[str] = mapped_column(String(10), default="#4F6EF7")
    start_time: Mapped[str] = mapped_column(String(20), default="")
    end_time: Mapped[str] = mapped_column(String(20), default="")
    reward_points: Mapped[int] = mapped_column(Integer, default=0)
    max_participants: Mapped[int] = mapped_column(Integer, default=0)
    current_participants: Mapped[int] = mapped_column(Integer, default=0)
    rules: Mapped[str] = mapped_column(Text, default="")  # JSON array
    target_audience: Mapped[str] = mapped_column(String(100), default="")
    created_by: Mapped[str] = mapped_column(String(50), default="")
    featured: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")
