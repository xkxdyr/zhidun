---
name: restart-and-fix-all-modules
overview: 强制重启后端进程加载新代码、在 chat_service.py 中补充情绪分析写入逻辑、验证风险检测种子数据和前端聊天恢复功能。
todos:
  - id: kill-old-backend
    content: 强制终止旧后端进程 PID 26572 并重启加载最新代码
    status: completed
  - id: add-sentiment-function
    content: 在 chat_service.py 中新增 _analyze_sentiment 关键词情绪分析函数
    status: completed
    dependencies:
      - kill-old-backend
  - id: integrate-sentiment
    content: 在 interaction.py 的 _finalize_chat 中调用 _analyze_sentiment 并写入 SentimentRecord
    status: completed
    dependencies:
      - add-sentiment-function
  - id: verify-all-fixes
    content: 重启后端，验证前后端通信、情绪分析写入、聊天恢复等全部功能
    status: completed
    dependencies:
      - integrate-sentiment
---

## 用户需求

用户报告以下功能全部失效：

- 上下文记忆缺失（AI 不记得用户名字、历史对话）
- 刷新网页后聊天记录丢失
- 用户发送的图片和语音消息缺失
- 风险监测模块不工作
- 情绪分析功能失效

## 产品概述

智盾反诈平台是一个 AI 驱动的反诈骗聊天应用，前端 React + 后端 FastAPI。当前的核心问题是后端进程未重启导致所有代码修改未生效，以及情绪分析模块有读取端点但缺少写入逻辑。

## 核心功能修复

- 强制终止并重启后端进程，加载包含名字记忆、会话清除/恢复等最新代码修改
- 补充情绪分析写入逻辑：在每次用户对话后，根据用户消息内容进行关键词匹配情绪分析，写入 SentimentRecord 表
- 验证前端聊天恢复功能（已有调试日志，重启后可见效果）
- 验证风险检测规则引擎是否正常工作

## 技术栈

- 后端：Python FastAPI + SQLAlchemy (async) + SQLite
- 前端：React + TypeScript + Vite
- 端口：前端 2300，后端 2350

## 实现方案

### 核心策略

1. **后端进程重启**：强制终止 PID 26572 旧进程，重新启动 uvicorn 加载完整最新代码
2. **情绪分析补充**：采用关键词匹配方案实现情绪分析，在 chat_service.py 中新增 `_analyze_sentiment` 函数，在 interaction.py 的 `_finalize_chat` 中调用写入

### 情绪分析设计

**方案选择**：关键词匹配（非 AI 调用）。理由：

- 项目中无 AI 情绪分析模块，引入外部调用会增加延迟和复杂度
- 关键词方案即时、可靠、零成本
- 与现有 `detect_risk`（也是关键词正则可匹配）保持一致的架构模式

**情绪分类规则**：

| 情绪标签 | 触发关键词 |
| --- | --- |
| anxious (焦虑) | 害怕、担心、紧张、怎么办、急、慌了 |
| angry (愤怒) | 骗子、该死、可恶、气死、坑人、报警 |
| confused (困惑) | 真的吗、不确定、是吗、什么意思、不懂 |
| negative (消极) | 完蛋、被骗、损失、转账、钱没了、后悔 |
| positive (积极) | 谢谢、还好、幸好、感谢、没问题 |
| neutral (中性) | 默认 |


**写入位置**：`_finalize_chat` 函数（interaction.py line 381），该函数在流式和非流式路径中都要调用，是统一的聊天后处理入口。

### 实现注意事项

- 情绪分析需在 `await db.commit()` 之前完成，保证事务一致性
- 情绪记录使用 `_uuid.uuid4().hex[:12]` 生成 ID，与项目现有模式一致
- `SentimentRecord` 必须 fields：id, user_id, username, session_id, label, confidence, keywords, text_preview, advice, risk_level, created_at
- 前端 Chat.tsx 的调试日志已就绪，重启后端后即可验证清除/恢复逻辑

## 架构设计

```mermaid
flowchart TD
    A[用户发送消息] --> B{use_ai?}
    B -->|是| C[AI 流式/非流式]
    B -->|否| D[规则引擎]
    C --> E[_finalize_chat]
    D --> E
    E --> F[保存机器人消息]
    E --> G[更新会话状态]
    E --> H[风险检测记录]
    E --> I[NEW: 情绪分析记录]
    F --> J[commit + 发积分]
    G --> J
    H --> J
    I --> J
```

## 目录结构

```
d:/trea_projects/match_project/demo02/
├── backend/
│   ├── services/
│   │   └── chat_service.py        # [MODIFY] 新增 _analyze_sentiment 函数
│   ├── routers/
│   │   └── interaction.py         # [MODIFY] 导入并调用 _analyze_sentiment，在 _finalize_chat 中写入情绪记录
│   └── models/
│       └── ai.py                  # [不修改] SentimentRecord 模型已定义，无需改动
└── reactProject/
    └── src/app/components/pages/
        └── Chat.tsx               # [不修改] 已有调试日志，重启后端后验证
```

## 关键代码结构

```python
# chat_service.py 新增函数签名
def _analyze_sentiment(text: str) -> dict:
    """关键词匹配情绪分析，返回 {label, confidence, keywords, advice}"""
    ...
```

```python
# interaction.py - _finalize_chat 中新增情绪记录
sentiment = _analyze_sentiment(req.message)
sentiment_record = SentimentRecord(
    id=_uuid.uuid4().hex[:12],
    user_id=current_user_id,
    username=user.nickname or user.username,
    session_id=session.id,
    label=sentiment["label"],
    confidence=sentiment["confidence"],
    keywords=json.dumps(sentiment["keywords"], ensure_ascii=False),
    text_preview=req.message[:200],
    advice=sentiment["advice"],
    risk_level=response.get("risk_level", "low"),
    created_at=now_str,
)
db.add(sentiment_record)
```