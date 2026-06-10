"""Pydantic schemas 定义"""
from pydantic import BaseModel, Field
from typing import Optional, Any
from datetime import datetime


# ============ Auth ============
class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6)
    nickname: str = ""


class GuestRegisterRequest(BaseModel):
    """游客注册：无需密码，自动生成账号"""
    pass


class SetPasswordRequest(BaseModel):
    """为游客账号设置密码"""
    password: str = Field(min_length=6)


# ============ User ============
class UserInfo(BaseModel):
    id: str
    username: str
    nickname: str
    avatar: str
    role: str
    status: str
    points: int
    level: int
    completed_scenarios: list[str] = []
    reported_items: int = 0
    chat_messages_count: int = 0
    knowledge_viewed: list[str] = []
    badges: list[dict] = []
    created_at: str = ""
    last_login_at: str = ""

    class Config:
        from_attributes = True


class UserUpdate(BaseModel):
    nickname: Optional[str] = None
    avatar: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None


# ============ Badge ============
class BadgeInfo(BaseModel):
    id: str
    name: str
    description: str
    emoji: str
    condition_type: str
    unlocked_at: Optional[str] = None


class UserBadgeResponse(BaseModel):
    id: str
    badge_id: str
    badge_name: str
    badge_emoji: str
    unlocked_at: str


# ============ Points ============
class PointsRecordResponse(BaseModel):
    id: str
    user_id: str
    username: str = ""
    amount: int
    type: str
    description: str
    created_at: str


# ============ Fraud Type ============
class FraudTypeInfo(BaseModel):
    id: str
    name: str
    short_name: str
    emoji: str
    color: str
    risk_level: str
    description: str
    characteristics: list[str] = []
    typical_script: list[str] = []
    red_flags: list[str] = []
    prevention: list[str] = []
    legal_reference: str
    hotline: str
    keywords: list[str] = []
    response_templates: list[str] = []
    cases: list[dict] = []
    case_count: int = 0
    view_count: int = 0
    status: str = "active"


class FraudCaseInfo(BaseModel):
    id: str
    fraud_type_id: str
    title: str
    summary: str
    loss: str


# ============ Scenario ============
class ScenarioChoiceInfo(BaseModel):
    id: str
    choice_label: str
    text: str
    is_correct: bool
    feedback: str
    points: int


class ScenarioStepInfo(BaseModel):
    id: str
    step_order: int
    narrative: str
    scammer_message: str = ""
    question: str
    choices: list[ScenarioChoiceInfo] = []


class ScenarioInfo(BaseModel):
    id: str
    title: str
    fraud_type_id: str
    emoji: str
    difficulty: str
    description: str
    total_points: int
    estimated_minutes: int
    completion_message: str
    steps: list[ScenarioStepInfo] = []
    play_count: int = 0
    complete_count: int = 0
    avg_score: float = 0


# ============ Risk Rule ============
class RiskRuleInfo(BaseModel):
    id: str
    name: str
    pattern: str
    level: str
    fraud_type: str
    intent_type: str
    message: str
    status: str
    hit_count: int
    precision: int
    created_at: str


# ============ Chat ============
class ChatMessageInfo(BaseModel):
    id: str
    role: str
    type: str
    text: str
    risk_level: str
    detected_fraud_type: str
    image_url: str = ""
    voice_url: str = ""
    voice_duration: int = 0
    created_at: str


class ChatSessionInfo(BaseModel):
    id: str
    user_id: str
    username: str = ""
    avatar: str = ""
    started_at: str
    ended_at: str = ""
    risk_level: str
    message_count: int
    last_message: str
    messages: list[ChatMessageInfo] = []


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    type: str = "text"  # text / image / voice
    image_url: str = ""
    voice_url: str = ""
    voice_duration: int = 0
    use_ai: bool = False  # 是否使用 AI 增强回复


class ChatResponseData(BaseModel):
    session_id: str
    message: dict
    points_earned: int = 0
    badge_unlocked: Optional[dict] = None


# ============ Risk Detection ============
class RiskDetectionInfo(BaseModel):
    id: str
    user_id: str
    username: str
    content: str
    risk_level: str
    fraud_type_id: str
    fraud_type_name: str
    action: str
    detail: str = ""
    status: str
    detected_at: str


# ============ Report ============
class ReportInfo(BaseModel):
    id: str
    user_id: str
    username: str
    type: str
    content: str
    url: str = ""
    contact: str = ""
    status: str
    result: str = ""
    handler_name: str = ""
    created_at: str
    processed_at: str = ""


class ReportCreate(BaseModel):
    type: str
    content: str
    url: str = ""
    contact: str = ""


# ============ Blacklist ============
class BlacklistInfo(BaseModel):
    id: str
    type: str
    value: str
    reason: str
    source: str
    status: str
    hit_count: int
    last_hit_at: str = ""
    created_at: str


class BlacklistCreate(BaseModel):
    type: str
    value: str
    reason: str
    source: str = "user_report"


# ============ Leaderboard ============
class LeaderboardEntryInfo(BaseModel):
    rank: int
    user_id: str
    username: str
    avatar: str
    points: int
    level: int
    completed_scenarios: int
    reports: int


# ============ Dashboard ============
class TrendDataInfo(BaseModel):
    date: str
    new_users: int
    risk_blocked: int
    reports: int


class DashboardStatsResponse(BaseModel):
    user_count: int
    user_count_change: float
    active_today: int
    active_today_change: float
    risk_blocked: int
    risk_blocked_change: float
    report_count: int
    report_count_change: float
    points_issued: int
    points_issued_change: float
    high_risk_events: int
    high_risk_events_change: float
    trends: list[TrendDataInfo] = []
    fraud_type_distribution: list[dict] = []
    risk_level_distribution: list[dict] = []
    recent_events: list[dict] = []
    report_stats: dict = {}
    recent_reports: list[dict] = []


# ============ Operation Log ============
class OperationLogInfo(BaseModel):
    id: str
    operator_id: str
    operator_name: str
    action: str
    target: str
    detail: str
    ip: str
    created_at: str


# ============ System Setting ============
class SystemSettingInfo(BaseModel):
    key: str
    value: str
    description: str
    category: str
    updated_at: str


class SystemSettingUpdate(BaseModel):
    value: str


# ============ Dict ============
class DictItemInfo(BaseModel):
    id: str
    category: str
    label: str
    value: str
    description: str
    color: str
    sort_order: int


# ============ Paginated ============
class PaginatedResponse(BaseModel):
    list: list[Any]
    total: int
    page: int
    page_size: int


# ============ Activity ============
class ActivityInfo(BaseModel):
    id: str
    name: str
    type: str
    status: str
    description: str
    cover_color: str
    start_time: str
    end_time: str
    reward_points: int
    max_participants: int
    current_participants: int
    rules: list[str] = []
    target_audience: str
    created_by: str
    featured: bool = False
    created_at: str
    updated_at: str


# ============ Model Config ============
class ModelConfigInfo(BaseModel):
    id: str
    name: str
    provider: str
    model_name: str
    api_endpoint: str
    api_key: str
    temperature: float
    max_tokens: int
    top_p: float
    status: str
    is_default: bool = False
    enabled_features: list[str] = []
    created_at: str
    updated_at: str
    last_test_at: str = ""
    response_time: int = 0


# ============ Prompt Template ============
class PromptTemplateInfo(BaseModel):
    id: str
    name: str
    scenario: str
    description: str
    system_prompt: str
    temperature: float
    max_tokens: int
    status: str
    use_count: int
    created_at: str
    updated_at: str


# ============ Generic response ============
class ApiResponse(BaseModel):
    success: bool = True
    message: str = ""
    data: Any = None
