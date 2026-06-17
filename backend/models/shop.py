"""积分商城模型 — 奖品 + 兑换记录"""
from sqlalchemy import String, Integer, Text, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base
from .user import gen_id, now


class Prize(Base):
    __tablename__ = "prizes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    name: Mapped[str] = mapped_column(String(100), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    emoji: Mapped[str] = mapped_column(String(10), default="🎁")
    image: Mapped[str] = mapped_column(String(256), default="")           # 图片URL
    points_required: Mapped[int] = mapped_column(Integer, default=0)      # 所需积分
    stock: Mapped[int] = mapped_column(Integer, default=0)                # 库存（0=无限）
    exchanged_count: Mapped[int] = mapped_column(Integer, default=0)      # 已兑换数量
    category: Mapped[str] = mapped_column(String(30), default="goods")    # goods / coupon / vip / other
    status: Mapped[str] = mapped_column(String(20), default="active")     # active / inactive
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")


class ExchangeRecord(Base):
    __tablename__ = "exchange_records"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=gen_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id"), index=True)
    prize_id: Mapped[str] = mapped_column(String(32), ForeignKey("prizes.id"))
    prize_name: Mapped[str] = mapped_column(String(100), default="")     # 冗余：兑换时奖品名
    prize_emoji: Mapped[str] = mapped_column(String(10), default="")     # 冗余：图标
    points_spent: Mapped[int] = mapped_column(Integer, default=0)        # 花费积分
    status: Mapped[str] = mapped_column(String(20), default="pending")   # pending / completed / cancelled
    created_at: Mapped[str] = mapped_column(String(20), default="")
    processed_at: Mapped[str] = mapped_column(String(20), default="")

    user: Mapped["User"] = relationship(back_populates="exchange_records")
    prize: Mapped["Prize"] = relationship()
