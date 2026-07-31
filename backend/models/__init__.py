"""所有数据库模型"""
from models.user import User, Badge, UserBadge, PointsRecord, Campus, CampusMember
from models.knowledge import FraudType, FraudCase, Scenario, ScenarioStep, ScenarioChoice, RiskRule, KnowledgeArticle
from models.interaction import ChatSession, ChatMessage, RiskDetection, Report, Blacklist
from models.management import OperationLog, SystemSetting, DictItem, Activity
from models.ai import ModelConfig, PromptTemplate, ModelCallLog, SentimentRecord, SelfLearnTask, SelfLearnReview, SelfLearnMaterial
from models.notification import Notification
from models.shop import Prize, ExchangeRecord
from models.vision import VisionResult


__all__ = [
    "User", "Badge", "UserBadge", "PointsRecord", "Campus", "CampusMember",
    "FraudType", "FraudCase", "Scenario", "ScenarioStep", "ScenarioChoice", "RiskRule", "KnowledgeArticle",
    "ChatSession", "ChatMessage", "RiskDetection", "Report", "Blacklist",
    "OperationLog", "SystemSetting", "DictItem", "Activity",
    "ModelConfig", "PromptTemplate", "ModelCallLog", "SentimentRecord",
    "SelfLearnTask", "SelfLearnReview", "SelfLearnMaterial",
    "Notification",
    "Prize", "ExchangeRecord",
    "VisionResult",
]
