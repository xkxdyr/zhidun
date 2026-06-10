"""通知模型"""
from sqlalchemy import Column, String, Integer, Text
from database import Base


class Notification(Base):
    """通知表 — 存储系统公告和用户通知"""
    __tablename__ = "notifications"

    id = Column(String(32), primary_key=True)
    user_id = Column(String(32), index=True, nullable=False)  # 接收用户ID，"all" 表示全体广播
    title = Column(String(200), nullable=False)
    content = Column(Text, default="")
    type = Column(String(20), default="info")       # info/warning/error/success/alert
    source = Column(String(20), default="system")    # system/risk/report/activity/admin
    link = Column(String(200), default="")
    read = Column(Integer, default=0)               # 0=未读, 1=已读
    created_at = Column(String(20), default="")
