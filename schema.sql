-- ============================================================================
-- 反诈盾 (Anti-Fraud Shield) 数据库 Schema DDL
-- 数据库: SQLite
-- 导出时间: 2026-06-10
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 模块一：用户 (User)
-- ----------------------------------------------------------------------------

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id                  TEXT PRIMARY KEY,                          -- 用户ID (UUID前12位)
    username            TEXT UNIQUE NOT NULL,                      -- 用户名
    nickname            TEXT DEFAULT '',                           -- 昵称
    password_hash       TEXT NOT NULL,                             -- 密码哈希
    avatar              TEXT DEFAULT '',                           -- 头像URL
    phone               TEXT DEFAULT '',                           -- 手机号
    email               TEXT DEFAULT '',                           -- 邮箱
    role                TEXT DEFAULT 'user',                       -- 角色: user / admin / super_admin
    status              TEXT DEFAULT 'active',                     -- 状态: active / inactive / banned
    points              INTEGER DEFAULT 0,                         -- 积分
    level               INTEGER DEFAULT 1,                         -- 等级
    completed_scenarios TEXT DEFAULT '',                           -- 已完成情景ID (JSON数组)
    reported_items      INTEGER DEFAULT 0,                         -- 举报次数
    chat_messages_count INTEGER DEFAULT 0,                         -- 聊天消息数
    knowledge_viewed    TEXT DEFAULT '',                           -- 已查看知识类型 (JSON数组)
    streak_days         INTEGER DEFAULT 0,                         -- 连续活跃天数
    last_active_at      TEXT DEFAULT '',                           -- 最后活跃时间
    created_at          TEXT DEFAULT '',                           -- 创建时间
    last_login_at       TEXT DEFAULT ''                            -- 最后登录时间
);

-- 徽章定义表
CREATE TABLE IF NOT EXISTS badges (
    id              TEXT PRIMARY KEY,                              -- 徽章ID
    name            TEXT NOT NULL,                                 -- 徽章名称
    description     TEXT DEFAULT '',                               -- 描述
    emoji           TEXT DEFAULT '',                               -- 图标emoji
    condition_type  TEXT DEFAULT '',                               -- 获取条件类型
    condition_value TEXT DEFAULT '',                               -- 获取条件值
    sort_order      INTEGER DEFAULT 0                              -- 排序
);

-- 用户徽章关联表
CREATE TABLE IF NOT EXISTS user_badges (
    id          TEXT PRIMARY KEY,                                  -- 关联ID
    user_id     TEXT NOT NULL,                                     -- 用户ID
    badge_id    TEXT NOT NULL,                                     -- 徽章ID
    unlocked_at TEXT DEFAULT '',                                   -- 获得时间
    FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE,
    FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_user_badges_user_id  ON user_badges(user_id);
CREATE INDEX IF NOT EXISTS idx_user_badges_badge_id ON user_badges(badge_id);

-- 积分记录表
CREATE TABLE IF NOT EXISTS points_records (
    id          TEXT PRIMARY KEY,                                  -- 记录ID
    user_id     TEXT NOT NULL,                                     -- 用户ID
    amount      INTEGER NOT NULL,                                  -- 积分数量
    type        TEXT NOT NULL,                                     -- 类型: earn / spend / bonus / penalty
    description TEXT DEFAULT '',                                   -- 描述
    created_at  TEXT DEFAULT '',                                   -- 创建时间
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_points_records_user_id ON points_records(user_id);


-- ----------------------------------------------------------------------------
-- 模块二：知识库 (Knowledge)
-- ----------------------------------------------------------------------------

-- 诈骗类型表
CREATE TABLE IF NOT EXISTS fraud_types (
    id                TEXT PRIMARY KEY,                            -- 类型ID
    name              TEXT NOT NULL,                               -- 类型名称 (如: 刷单返利诈骗)
    short_name        TEXT,                                        -- 简称
    emoji             TEXT DEFAULT '',                             -- 图标
    color             TEXT DEFAULT '',                             -- 颜色
    risk_level        TEXT NOT NULL,                               -- 风险等级: medium / high / critical
    description       TEXT DEFAULT '',                             -- 描述
    characteristics   TEXT DEFAULT '',                             -- 特征 (JSON数组)
    typical_script    TEXT DEFAULT '',                             -- 典型话术 (JSON数组)
    red_flags         TEXT DEFAULT '',                             -- 预警信号 (JSON数组)
    prevention        TEXT DEFAULT '',                             -- 预防措施 (JSON数组)
    legal_reference   TEXT DEFAULT '',                             -- 法律依据
    hotline           TEXT DEFAULT '',                             -- 举报热线
    keywords          TEXT DEFAULT '',                             -- 关键词 (JSON数组)
    response_templates TEXT DEFAULT '',                            -- 应答模板 (JSON数组)
    case_count        INTEGER DEFAULT 0,                           -- 关联案例数
    view_count        INTEGER DEFAULT 0,                           -- 查看次数
    status            TEXT DEFAULT 'active',                       -- 状态
    created_at        TEXT DEFAULT '',                             -- 创建时间
    updated_at        TEXT DEFAULT ''                              -- 更新时间
);

-- 反诈案例表
CREATE TABLE IF NOT EXISTS fraud_cases (
    id            TEXT PRIMARY KEY,                                -- 案例ID
    fraud_type_id TEXT NOT NULL,                                   -- 所属诈骗类型
    title         TEXT NOT NULL,                                   -- 案例标题
    summary       TEXT DEFAULT '',                                 -- 摘要
    loss          TEXT DEFAULT '',                                 -- 损失金额
    created_at    TEXT DEFAULT '',                                 -- 创建时间
    FOREIGN KEY (fraud_type_id) REFERENCES fraud_types(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fraud_cases_fraud_type_id ON fraud_cases(fraud_type_id);

-- 情景模拟表
CREATE TABLE IF NOT EXISTS scenarios (
    id                 TEXT PRIMARY KEY,                           -- 情景ID
    title              TEXT NOT NULL,                              -- 标题
    fraud_type_id      TEXT NOT NULL,                              -- 所属诈骗类型
    emoji              TEXT DEFAULT '',                            -- 图标
    difficulty         TEXT NOT NULL,                              -- 难度: easy / medium / hard
    description        TEXT DEFAULT '',                            -- 描述
    total_points       INTEGER DEFAULT 100,                        -- 总分
    estimated_minutes  INTEGER DEFAULT 5,                          -- 预计用时(分钟)
    completion_message TEXT DEFAULT '',                            -- 完成提示
    play_count         INTEGER DEFAULT 0,                          -- 体验次数
    complete_count     INTEGER DEFAULT 0,                          -- 完成次数
    avg_score          REAL DEFAULT 0,                             -- 平均分
    status             TEXT DEFAULT 'active',                      -- 状态
    created_at         TEXT DEFAULT '',                            -- 创建时间
    updated_at         TEXT DEFAULT '',                            -- 更新时间
    FOREIGN KEY (fraud_type_id) REFERENCES fraud_types(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_scenarios_fraud_type_id ON scenarios(fraud_type_id);

-- 情景步骤表
CREATE TABLE IF NOT EXISTS scenario_steps (
    id              TEXT PRIMARY KEY,                              -- 步骤ID
    scenario_id     TEXT NOT NULL,                                 -- 所属情景
    step_order      INTEGER NOT NULL,                              -- 步骤序号
    narrative       TEXT DEFAULT '',                               -- 情景叙述
    scammer_message TEXT DEFAULT '',                               -- 骗子消息
    question        TEXT DEFAULT '',                               -- 问题
    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_scenario_steps_scenario_id ON scenario_steps(scenario_id);

-- 情景选项表
CREATE TABLE IF NOT EXISTS scenario_choices (
    id           TEXT PRIMARY KEY,                                 -- 选项ID
    step_id      TEXT NOT NULL,                                    -- 所属步骤
    choice_label TEXT NOT NULL,                                    -- 选项标签 (A/B/C)
    text         TEXT NOT NULL,                                    -- 选项文字
    is_correct   INTEGER DEFAULT 0,                                -- 是否正确答案
    feedback     TEXT DEFAULT '',                                  -- 反馈信息
    points       INTEGER DEFAULT 0,                                -- 得分
    FOREIGN KEY (step_id) REFERENCES scenario_steps(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_scenario_choices_step_id ON scenario_choices(step_id);

-- 风险规则表
CREATE TABLE IF NOT EXISTS risk_rules (
    id          TEXT PRIMARY KEY,                                  -- 规则ID
    name        TEXT NOT NULL,                                     -- 规则名称
    pattern     TEXT NOT NULL,                                     -- 匹配模式(正则)
    level       TEXT NOT NULL,                                     -- 风险等级: low / medium / high / critical
    fraud_type  TEXT DEFAULT '',                                   -- 诈骗类型
    intent_type TEXT DEFAULT 'keyword',                            -- 意图类型: keyword / pattern / context
    message     TEXT DEFAULT '',                                   -- 匹配提示
    status      TEXT DEFAULT 'active',                             -- 状态
    hit_count   INTEGER DEFAULT 0,                                 -- 命中次数
    precision   INTEGER DEFAULT 0,                                 -- 精确度
    created_at  TEXT DEFAULT ''                                    -- 创建时间
);

-- 知识文章表
CREATE TABLE IF NOT EXISTS knowledge_articles (
    id            TEXT PRIMARY KEY,                                -- 文章ID
    title         TEXT NOT NULL,                                   -- 标题
    fraud_type_id TEXT,                                            -- 所属诈骗类型 (可为空)
    content       TEXT DEFAULT '',                                 -- 内容
    category      TEXT DEFAULT '',                                 -- 分类: prevention / case / law / tips
    status        TEXT DEFAULT 'active',                           -- 状态
    view_count    INTEGER DEFAULT 0,                               -- 查看次数
    created_at    TEXT DEFAULT '',                                 -- 创建时间
    updated_at    TEXT DEFAULT '',                                 -- 更新时间
    FOREIGN KEY (fraud_type_id) REFERENCES fraud_types(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_knowledge_articles_fraud_type_id ON knowledge_articles(fraud_type_id);


-- ----------------------------------------------------------------------------
-- 模块三：交互 (Interaction)
-- ----------------------------------------------------------------------------

-- 聊天会话表
CREATE TABLE IF NOT EXISTS chat_sessions (
    id            TEXT PRIMARY KEY,                                -- 会话ID
    user_id       TEXT NOT NULL,                                   -- 用户ID
    started_at    TEXT DEFAULT '',                                 -- 开始时间
    ended_at      TEXT DEFAULT '',                                 -- 结束时间
    risk_level    TEXT DEFAULT 'none',                             -- 风险等级
    message_count INTEGER DEFAULT 0,                               -- 消息数
    last_message  TEXT DEFAULT '',                                 -- 最后一条消息
    status        TEXT DEFAULT 'active',                           -- 状态: active / ended
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id);

-- 聊天消息表
CREATE TABLE IF NOT EXISTS chat_messages (
    id                 TEXT PRIMARY KEY,                           -- 消息ID
    session_id         TEXT NOT NULL,                              -- 所属会话
    role               TEXT NOT NULL,                              -- 角色: user / bot
    type               TEXT DEFAULT 'text',                        -- 类型: text / image / voice
    text               TEXT DEFAULT '',                            -- 消息文本
    risk_level         TEXT DEFAULT 'none',                        -- 风险等级
    detected_fraud_type TEXT DEFAULT '',                           -- 检测到的诈骗类型
    image_url          TEXT DEFAULT '',                            -- 图片URL
    voice_url          TEXT DEFAULT '',                            -- 语音URL
    voice_duration     INTEGER DEFAULT 0,                          -- 语音时长(秒)
    created_at         TEXT DEFAULT '',                            -- 创建时间
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);

-- 风险检测记录表
CREATE TABLE IF NOT EXISTS risk_detections (
    id              TEXT PRIMARY KEY,                              -- 检测ID
    user_id         TEXT NOT NULL,                                 -- 用户ID
    content         TEXT DEFAULT '',                               -- 检测内容
    risk_level      TEXT NOT NULL,                                 -- 风险等级: low / medium / high / critical
    fraud_type_id   TEXT DEFAULT '',                               -- 诈骗类型ID
    fraud_type_name TEXT DEFAULT '',                               -- 诈骗类型名称
    action          TEXT DEFAULT 'logged',                         -- 处置: blocked / warned / logged / manual_review
    detail          TEXT DEFAULT '',                               -- 详情
    status          TEXT DEFAULT 'active',                         -- 状态
    detected_at     TEXT DEFAULT '',                               -- 检测时间
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_risk_detections_user_id ON risk_detections(user_id);

-- 举报表
CREATE TABLE IF NOT EXISTS reports (
    id           TEXT PRIMARY KEY,                                 -- 举报ID
    user_id      TEXT NOT NULL,                                    -- 举报人ID
    type         TEXT NOT NULL,                                    -- 类型: fraud / harassment / spam / phishing / other
    content      TEXT DEFAULT '',                                  -- 举报内容
    url          TEXT DEFAULT '',                                  -- 相关链接
    contact      TEXT DEFAULT '',                                  -- 联系方式
    status       TEXT DEFAULT 'pending',                           -- 状态: pending / processing / resolved / rejected
    result       TEXT DEFAULT '',                                  -- 处理结果
    handler_id   TEXT DEFAULT '',                                  -- 处理人ID
    handler_name TEXT DEFAULT '',                                  -- 处理人名称
    created_at   TEXT DEFAULT '',                                  -- 创建时间
    processed_at TEXT DEFAULT '',                                  -- 处理时间
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reports_user_id ON reports(user_id);

-- 黑名单表
CREATE TABLE IF NOT EXISTS blacklists (
    id          TEXT PRIMARY KEY,                                  -- 黑名单ID
    type        TEXT NOT NULL,                                     -- 类型: url / phone / account
    value       TEXT NOT NULL,                                     -- 黑名单值
    reason      TEXT DEFAULT '',                                   -- 拉黑原因
    source      TEXT DEFAULT '',                                   -- 来源
    status      TEXT DEFAULT 'active',                             -- 状态
    hit_count   INTEGER DEFAULT 0,                                 -- 命中次数
    last_hit_at TEXT DEFAULT '',                                   -- 最后命中时间
    created_at  TEXT DEFAULT ''                                    -- 创建时间
);


-- ----------------------------------------------------------------------------
-- 模块四：管理 (Management)
-- ----------------------------------------------------------------------------

-- 操作日志表
CREATE TABLE IF NOT EXISTS operation_logs (
    id            TEXT PRIMARY KEY,                                -- 日志ID
    operator_id   TEXT DEFAULT '',                                 -- 操作人ID
    operator_name TEXT DEFAULT '',                                 -- 操作人名称
    action        TEXT NOT NULL,                                   -- 操作动作
    target        TEXT DEFAULT '',                                 -- 操作对象
    detail        TEXT DEFAULT '',                                 -- 详情
    ip            TEXT DEFAULT '',                                 -- IP地址
    created_at    TEXT DEFAULT ''                                  -- 创建时间
);

-- 系统设置表
CREATE TABLE IF NOT EXISTS system_settings (
    key         TEXT PRIMARY KEY,                                  -- 设置键
    value       TEXT DEFAULT '',                                   -- 设置值
    description TEXT DEFAULT '',                                   -- 描述
    category    TEXT DEFAULT '',                                   -- 分类
    updated_at  TEXT DEFAULT ''                                    -- 更新时间
);

-- 字典项表
CREATE TABLE IF NOT EXISTS dict_items (
    id          TEXT PRIMARY KEY,                                  -- 字典ID
    category    TEXT NOT NULL,                                     -- 字典分类
    label       TEXT NOT NULL,                                     -- 标签
    value       TEXT NOT NULL,                                     -- 值
    description TEXT DEFAULT '',                                   -- 描述
    color       TEXT DEFAULT '',                                   -- 颜色
    sort_order  INTEGER DEFAULT 0                                  -- 排序
);

-- 活动表
CREATE TABLE IF NOT EXISTS activities (
    id                   TEXT PRIMARY KEY,                         -- 活动ID
    name                 TEXT NOT NULL,                            -- 活动名称
    type                 TEXT NOT NULL,                            -- 类型: online / offline / reward / campaign
    status               TEXT DEFAULT 'draft',                     -- 状态: draft / upcoming / active / ended / cancelled
    description          TEXT DEFAULT '',                          -- 描述
    cover_color          TEXT DEFAULT '#4F6EF7',                   -- 封面颜色
    start_time           TEXT DEFAULT '',                          -- 开始时间
    end_time             TEXT DEFAULT '',                          -- 结束时间
    reward_points        INTEGER DEFAULT 0,                        -- 奖励积分
    max_participants     INTEGER DEFAULT 0,                        -- 最大参与人数
    current_participants INTEGER DEFAULT 0,                        -- 当前参与人数
    rules                TEXT DEFAULT '',                          -- 规则 (JSON数组)
    target_audience      TEXT DEFAULT '',                          -- 目标用户
    created_by           TEXT DEFAULT '',                          -- 创建人
    featured             INTEGER DEFAULT 0,                        -- 是否推荐
    created_at           TEXT DEFAULT '',                          -- 创建时间
    updated_at           TEXT DEFAULT ''                           -- 更新时间
);


-- ----------------------------------------------------------------------------
-- 模块五：AI 配置与日志 (AI)
-- ----------------------------------------------------------------------------

-- AI模型配置表
CREATE TABLE IF NOT EXISTS model_configs (
    id                  TEXT PRIMARY KEY,                          -- 配置ID
    name                TEXT NOT NULL,                             -- 配置名称
    provider            TEXT NOT NULL,                             -- 提供商: openai / qwen / glm / deepseek / hunyuan / custom
    model_name          TEXT NOT NULL,                             -- 模型名称
    api_endpoint        TEXT DEFAULT '',                           -- API端点
    api_key             TEXT DEFAULT '',                           -- API密钥
    temperature         REAL DEFAULT 0.7,                          -- 温度
    max_tokens          INTEGER DEFAULT 4096,                      -- 最大token数
    top_p               REAL DEFAULT 0.9,                          -- top_p采样
    status              TEXT DEFAULT 'disconnected',               -- 状态: connected / disconnected / error
    is_default          INTEGER DEFAULT 0,                         -- 是否默认
    supports_vision     INTEGER DEFAULT 0,                         -- 支持图片识别
    supports_audio      INTEGER DEFAULT 0,                         -- 支持语音识别
    applicable_scenarios TEXT DEFAULT '',                          -- 适用场景 (JSON数组)
    enabled_features    TEXT DEFAULT '',                           -- 启用的功能 (JSON数组)
    created_at          TEXT DEFAULT '',                           -- 创建时间
    updated_at          TEXT DEFAULT '',                           -- 更新时间
    last_test_at        TEXT DEFAULT '',                           -- 最后测试时间
    response_time       INTEGER DEFAULT 0,                         -- 响应时间(ms)
    weight              INTEGER DEFAULT 100,                       -- 使用权重(0-1000)
    auto_adjust         INTEGER DEFAULT 0                          -- 自动调整权重: 0=否 1=是
);

-- 提示词模板表
CREATE TABLE IF NOT EXISTS prompt_templates (
    id            TEXT PRIMARY KEY,                                -- 模板ID
    name          TEXT NOT NULL,                                   -- 模板名称
    scenario      TEXT NOT NULL,                                   -- 场景: 反诈劝阻/知识问答/风险研判/情景模拟/举报处理/情感分析
    description   TEXT DEFAULT '',                                 -- 描述
    system_prompt TEXT DEFAULT '',                                 -- 系统提示词
    temperature   REAL DEFAULT 0.7,                                -- 温度
    max_tokens    INTEGER DEFAULT 2048,                            -- 最大token数
    status        TEXT DEFAULT 'active',                           -- 状态
    use_count     INTEGER DEFAULT 0,                               -- 使用次数
    created_at    TEXT DEFAULT '',                                 -- 创建时间
    updated_at    TEXT DEFAULT ''                                  -- 更新时间
);

-- 模型调用日志表
CREATE TABLE IF NOT EXISTS model_call_logs (
    id                 TEXT PRIMARY KEY,                           -- 日志ID
    model_id           TEXT DEFAULT '',                            -- 模型ID
    model_name         TEXT DEFAULT '',                            -- 模型名称
    prompt_template_id TEXT DEFAULT '',                            -- 提示词模板ID
    scenario           TEXT DEFAULT '',                            -- 场景
    input_preview      TEXT DEFAULT '',                            -- 输入预览
    output_preview     TEXT DEFAULT '',                            -- 输出预览
    tokens_used        INTEGER DEFAULT 0,                          -- 消耗token数
    response_time      INTEGER DEFAULT 0,                          -- 响应时间(ms)
    success            INTEGER DEFAULT 1,                          -- 是否成功
    error_message      TEXT DEFAULT '',                            -- 错误信息
    created_at         TEXT DEFAULT ''                             -- 创建时间
);

-- 情感分析记录表
CREATE TABLE IF NOT EXISTS sentiment_records (
    id           TEXT PRIMARY KEY,                                 -- 记录ID
    user_id      TEXT DEFAULT '',                                  -- 用户ID
    username     TEXT DEFAULT '',                                  -- 用户名
    session_id   TEXT DEFAULT '',                                  -- 会话ID
    label        TEXT NOT NULL,                                    -- 情感标签: positive/negative/neutral/anxious/angry/confused
    confidence   REAL DEFAULT 0,                                   -- 置信度
    keywords     TEXT DEFAULT '',                                  -- 关键词 (JSON数组)
    text_preview TEXT DEFAULT '',                                  -- 文本预览
    advice       TEXT DEFAULT '',                                  -- 建议
    risk_level   TEXT DEFAULT 'low',                               -- 风险等级
    created_at   TEXT DEFAULT ''                                   -- 创建时间
);
CREATE INDEX IF NOT EXISTS idx_sentiment_records_user_id    ON sentiment_records(user_id);
CREATE INDEX IF NOT EXISTS idx_sentiment_records_session_id ON sentiment_records(session_id);

-- 自学习任务表
CREATE TABLE IF NOT EXISTS self_learn_tasks (
    id               TEXT PRIMARY KEY,                             -- 任务ID
    name             TEXT NOT NULL,                                -- 任务名称
    model_id         TEXT DEFAULT '',                              -- 模型ID
    model_name       TEXT DEFAULT '',                              -- 模型名称
    source_types     TEXT DEFAULT '',                              -- 数据源类型 (JSON数组)
    source_filter    TEXT DEFAULT '',                              -- 数据源过滤
    generation_count INTEGER DEFAULT 0,                            -- 生成数量
    temperature      REAL DEFAULT 0.7,                             -- 温度
    top_p            REAL DEFAULT 0.9,                             -- top_p
    status           TEXT DEFAULT 'idle',                          -- 状态: idle / running / paused / completed
    enabled          INTEGER DEFAULT 0,                            -- 是否启用
    version          TEXT DEFAULT 'v1.0',                          -- 版本
    total_generated  INTEGER DEFAULT 0,                            -- 总生成数
    total_reviewed   INTEGER DEFAULT 0,                            -- 总审核数
    total_approved   INTEGER DEFAULT 0,                            -- 总通过数
    total_rejected   INTEGER DEFAULT 0,                            -- 总拒绝数
    error_message    TEXT DEFAULT '',                              -- 错误信息
    created_at       TEXT DEFAULT '',                              -- 创建时间
    started_at       TEXT DEFAULT '',                              -- 启动时间
    completed_at     TEXT DEFAULT ''                               -- 完成时间
);

-- 自学习审核记录表
CREATE TABLE IF NOT EXISTS self_learn_reviews (
    id                 TEXT PRIMARY KEY,                           -- 审核ID
    task_id            TEXT DEFAULT '',                            -- 任务ID
    task_name          TEXT DEFAULT '',                            -- 任务名称
    version            TEXT DEFAULT '',                            -- 版本
    source_ids         TEXT DEFAULT '',                            -- 源ID列表 (JSON数组)
    source_names       TEXT DEFAULT '',                            -- 源名称列表 (JSON数组)
    generated_type     TEXT NOT NULL,                              -- 生成类型: fraud_case / script / risk_rule / knowledge
    generated_data     TEXT DEFAULT '',                            -- 生成数据 (JSON)
    original_data      TEXT DEFAULT '',                            -- 原始数据 (JSON)
    ai_score           INTEGER DEFAULT 0,                          -- AI评分
    ai_evaluation      TEXT DEFAULT '',                            -- AI评价
    contamination_risk TEXT DEFAULT 'low',                         -- 污染风险
    risk_reason        TEXT DEFAULT '',                            -- 风险原因
    status             TEXT DEFAULT 'pending',                     -- 状态: pending / approved / rejected / modified
    reviewed_by        TEXT DEFAULT '',                            -- 审核人
    reviewed_at        TEXT DEFAULT '',                            -- 审核时间
    review_comment     TEXT DEFAULT '',                            -- 审核意见
    created_at         TEXT DEFAULT ''                             -- 创建时间
);

-- 自学习素材表
CREATE TABLE IF NOT EXISTS self_learn_materials (
    id                TEXT PRIMARY KEY,                            -- 素材ID
    review_item_id    TEXT DEFAULT '',                             -- 审核项ID
    version           TEXT DEFAULT '',                             -- 版本
    type              TEXT NOT NULL,                               -- 类型
    content           TEXT DEFAULT '',                             -- 内容 (JSON)
    source_task_id    TEXT DEFAULT '',                             -- 来源任务ID
    source_task_name  TEXT DEFAULT '',                             -- 来源任务名称
    source_version    TEXT DEFAULT '',                             -- 来源版本
    merged_to         TEXT DEFAULT '',                             -- 合并目标
    merged_at         TEXT DEFAULT '',                             -- 合并时间
    merged_by         TEXT DEFAULT '',                             -- 合并人
    is_active         INTEGER DEFAULT 1,                           -- 是否激活
    rollback_version  TEXT DEFAULT '',                             -- 回滚版本
    fingerprint       TEXT DEFAULT ''                              -- 指纹
);


-- ----------------------------------------------------------------------------
-- 模块六：通知 (Notification)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS notifications (
    id         TEXT PRIMARY KEY,                                   -- 通知ID
    user_id    TEXT NOT NULL,                                      -- 接收用户ID ("all"=全体广播)
    title      TEXT NOT NULL,                                      -- 标题
    content    TEXT DEFAULT '',                                    -- 内容
    type       TEXT DEFAULT 'info',                                -- 类型: info/warning/error/success/alert
    source     TEXT DEFAULT 'system',                              -- 来源: system/risk/report/activity/admin
    link       TEXT DEFAULT '',                                    -- 链接
    read       INTEGER DEFAULT 0,                                  -- 0=未读, 1=已读
    created_at TEXT DEFAULT ''                                     -- 创建时间
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);


-- ----------------------------------------------------------------------------
-- 模块七：积分商城 (Points Shop)
-- ----------------------------------------------------------------------------

-- 奖品表
CREATE TABLE IF NOT EXISTS prizes (
    id               TEXT PRIMARY KEY,                              -- 奖品ID
    name             TEXT NOT NULL,                                 -- 奖品名称
    description      TEXT DEFAULT '',                               -- 描述
    emoji            TEXT DEFAULT '',                               -- 图标emoji
    image            TEXT DEFAULT '',                               -- 图片URL
    points_required  INTEGER NOT NULL,                              -- 所需积分
    stock            INTEGER DEFAULT 0,                             -- 库存
    exchanged_count  INTEGER DEFAULT 0,                             -- 已兑换次数
    category         TEXT DEFAULT 'other',                          -- 分类: physical/virtual/voucher/other
    status           TEXT DEFAULT 'active',                         -- 状态: active/inactive
    sort_order       INTEGER DEFAULT 0,                             -- 排序
    created_at       TEXT DEFAULT '',                               -- 创建时间
    updated_at       TEXT DEFAULT ''                                -- 更新时间
);

-- 兑换记录表
CREATE TABLE IF NOT EXISTS exchange_records (
    id            TEXT PRIMARY KEY,                                  -- 记录ID
    user_id       TEXT NOT NULL,                                     -- 用户ID
    prize_id      TEXT NOT NULL,                                     -- 奖品ID
    prize_name    TEXT DEFAULT '',                                   -- 奖品名称(快照)
    prize_emoji   TEXT DEFAULT '',                                   -- 奖品图标(快照)
    points_spent  INTEGER NOT NULL,                                  -- 消耗积分
    status        TEXT DEFAULT 'completed',                          -- 状态: completed/cancelled
    created_at    TEXT DEFAULT '',                                   -- 兑换时间
    processed_at  TEXT DEFAULT '',                                   -- 处理时间
    FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE,
    FOREIGN KEY (prize_id) REFERENCES prizes(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_exchange_records_user_id  ON exchange_records(user_id);
CREATE INDEX IF NOT EXISTS idx_exchange_records_prize_id ON exchange_records(prize_id);


-- ============================================================================
-- 索引汇总 (FK索引已在各表定义中，此处仅列出额外的业务索引)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role     ON users(role);
CREATE INDEX IF NOT EXISTS idx_fraud_cases_type    ON fraud_cases(fraud_type_id);
CREATE INDEX IF NOT EXISTS idx_scenarios_type      ON scenarios(fraud_type_id);
