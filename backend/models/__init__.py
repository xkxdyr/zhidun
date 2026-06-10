"""所有数据库模型"""
from models.user import User, Badge, UserBadge, PointsRecord
from models.knowledge import FraudType, FraudCase, Scenario, ScenarioStep, ScenarioChoice, RiskRule, KnowledgeArticle
from models.interaction import ChatSession, ChatMessage, RiskDetection, Report, Blacklist
from models.management import OperationLog, SystemSetting, DictItem, Activity
from models.ai import ModelConfig, PromptTemplate, ModelCallLog, SentimentRecord, SelfLearnTask, SelfLearnReview, SelfLearnMaterial
from models.notification import Notification

__all__ = [
    "User", "Badge", "UserBadge", "PointsRecord",
    "FraudType", "FraudCase", "Scenario", "ScenarioStep", "ScenarioChoice", "RiskRule", "KnowledgeArticle",
    "ChatSession", "ChatMessage", "RiskDetection", "Report", "Blacklist",
    "OperationLog", "SystemSetting", "DictItem", "Activity",
    "ModelConfig", "PromptTemplate", "ModelCallLog", "SentimentRecord",
    "SelfLearnTask", "SelfLearnReview", "SelfLearnMaterial",
    "Notification",
]
