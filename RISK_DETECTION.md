# 风险检测功能完整实现与原理说明

## 📋 目录

1. [功能概述](#功能概述)
2. [架构设计](#架构设计)
3. [四大检测模块详解](#四大检测模块详解)
4. [技术实现原理](#技术实现原理)
5. [API 接口文档](#api-接口文档)
6. [前端集成](#前端集成)
7. [部署与依赖](#部署与依赖)

---

## 功能概述

智盾反诈平台的风险检测系统提供 **四种检测能力**：

| 检测类型 | 说明 | 应用场景 |
|---------|------|---------|
| **链接检测** | URL 模式分析 + 黑名单匹配 | 可疑短链接、钓鱼网站识别 |
| **内容检测** | 关键词匹配 + 风险规则引擎 | 聊天记录、短信、通知文本扫描 |
| **图片检测** | OCR 文字提取 + 内容分析 | 诈骗截图、虚假宣传图片识别 |
| **文件检测** | 文档解析 + 文本提取 + 风险分析 | PDF/Word 文档内容扫描 |

---

## 架构设计

### 1. 整体架构

```
┌─────────────────────────────────────────────────────────┐
│                      前端 (React)                        │
│  ┌──────────┬──────────┬──────────┬──────────┐         │
│  │ 链接检测 │ 内容检测 │ 图片检测 │ 文件检测 │         │
│  └────┬─────┴────┬─────┴────┬─────┴────┬─────┘         │
└───────┼──────────┼──────────┼──────────┼───────────────┘
        │          │          │          │
        │    HTTP POST (JSON / FormData) │
        ▼          ▼          ▼          ▼
┌─────────────────────────────────────────────────────────┐
│              后端 FastAPI (/api/detect)                 │
│  ┌──────────────────────────────────────────────────┐  │
│  │  检测路由层 (detect.py)                           │  │
│  │  - /detect/link    - /detect/content              │  │
│  │  - /detect/image   - /detect/file                 │  │
│  └────────────────┬──────────────────────────────────┘  │
│                   ▼                                      │
│  ┌──────────────────────────────────────────────────┐  │
│  │  风险分析引擎                                      │  │
│  │  • URL 模式匹配 (正则 + 黑名单)                   │  │
│  │  • 关键词检测 (critical/high/medium)              │  │
│  │  • 数据库规则匹配 (RiskRule 表)                   │  │
│  │  • OCR 文字提取 (Pillow + pytesseract)            │  │
│  │  • 文档解析 (PyPDF2 + python-docx)                │  │
│  └────────────────┬──────────────────────────────────┘  │
│                   ▼                                      │
│  ┌──────────────────────────────────────────────────┐  │
│  │  风险评分与建议生成                                │  │
│  │  - 风险等级: safe / suspicious / dangerous        │  │
│  │  - 风险分数: 0-100                                 │  │
│  │  - 匹配规则、关键词、防护建议                      │  │
│  └──────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

### 2. 数据流

```
用户输入 → 前端验证 → API 请求 → 后端检测引擎
    ↓
风险分析（模式匹配 + 规则引擎 + OCR/解析）
    ↓
生成结果（风险等级 + 分数 + 原因 + 建议）
    ↓
返回前端 → UI 展示 → 记录历史
```

---

## 四大检测模块详解

### 1. 链接检测 (Link Detection)

#### 原理

**三层防护机制**：

```python
# 第一层：白名单检查
SAFE_DOMAINS = ['gov.cn', 'police.com.cn', ...]
if hostname.endswith(safe_domain):
    return 'safe'

# 第二层：黑名单模式匹配
URL_BLACKLIST_PATTERNS = [
    (r'bit\.ly|tinyurl|t\.cn', '短链接服务', 60),
    (r'login.*verify', '钓鱼登录页面', 90),
    (r'\d+\.\d+\.\d+\.\d+', 'IP地址直连', 85),
    ...
]

# 第三层：异常特征检测
- IP 地址直接访问 → 高危
- 域名超长 (>50字符) → 可疑
- 数字子域名 → 可疑
```

#### 风险评分算法

```
分数 = max(匹配到的所有模式的最高分数)

分数 ≥ 80  → dangerous (高风险)
分数 ≥ 50  → suspicious (可疑)
分数 < 50  → suspicious (未知链接默认可疑)
```

#### 检测示例

```
输入: http://192.168.1.1/login-verify
分析:
  ✓ 命中 "IP地址直连" (85分)
  ✓ 命中 "钓鱼登录页面" (90分)
结果:
  风险等级: dangerous
  风险分数: 90
  原因: ["钓鱼登录页面", "使用IP地址直接访问"]
  建议: ["🚫 强烈建议不要点击或访问", "📞 请拨打96110"]
```

---

### 2. 内容检测 (Content Detection)

#### 原理

**分级关键词匹配 + 诈骗类型识别**：

```python
CONTENT_RISK_KEYWORDS = {
    'critical': [  # 极高风险 (30分/个)
        '安全账户', '配合调查', '公检法', '涉嫌洗钱',
        '资金冻结', '解冻金', '保证金', '立即转账'
    ],
    'high': [  # 高风险 (15分/个)
        '高额返利', '稳赚不赔', '内部消息', '刷单',
        '充值返现', '垫付', '点击链接', '输入验证码'
    ],
    'medium': [  # 中风险 (5分/个)
        '免费领取', '限时优惠', '添加微信', '扫码',
        '投资理财', '虚拟货币', '网络兼职'
    ],
}
```

#### 风险评分公式

```
分数 = critical_count × 30 + high_count × 15 + medium_count × 5
分数上限 = 100

critical_count ≥ 2 或 分数 ≥ 80  → critical (极高)
critical_count ≥ 1 或 分数 ≥ 50  → high (高)
high_count ≥ 1 或 分数 ≥ 20      → medium (中)
否则                              → safe (安全)
```

#### 诈骗类型识别

```python
关键词 → 诈骗类型映射:
  "公检法", "配合调查" → 冒充公检法
  "刷单", "兼职" → 刷单返利
  "投资", "理财", "收益" → 虚假投资
  "打字员" → 网络兼职
```

#### 检测示例

```
输入: "你涉嫌洗钱，请配合调查，立即转账到安全账户"
分析:
  ✓ 命中 critical 关键词: "涉嫌洗钱", "配合调查", "立即转账", "安全账户"
  ✓ 分数: 4 × 30 = 120 (上限100)
  ✓ 识别类型: 冒充公检法
结果:
  风险等级: critical
  风险分数: 100
  匹配关键词: ["涉嫌洗钱", "配合调查", "立即转账", "安全账户"]
  诈骗类型: ["冒充公检法"]
```

---

### 3. 图片检测 (Image Detection)

#### 原理

**OCR 文字提取 + 内容检测**：

```
上传图片 (JPG/PNG/GIF/WebP)
    ↓
Pillow 加载图像
    ↓
pytesseract OCR 识别 (中英文混合)
    ↓
提取文本内容
    ↓
调用内容检测引擎 (复用 analyze_content_keywords)
    ↓
返回风险结果
```

#### 技术栈

```python
from PIL import Image
import pytesseract
import io

# 读取图片
image = Image.open(io.BytesIO(image_data))

# OCR 识别 (支持中英文)
text = pytesseract.image_to_string(image, lang='chi_sim+eng')

# 内容检测
level, score, keywords, fraud_types = analyze_content_keywords(text)
```

#### 依赖要求

1. **Python 库**：
   - `Pillow` (图像处理)
   - `pytesseract` (OCR Python 接口)

2. **系统依赖**：
   - `tesseract-ocr` (需要单独安装)
   - Windows: `choco install tesseract`
   - Linux: `apt install tesseract-ocr tesseract-ocr-chi-sim`
   - macOS: `brew install tesseract tesseract-lang`

#### 检测示例

```
上传: [截图包含 "日赚千元，稳赚不赔，加微信"]
OCR提取: "日赚千元，稳赚不赔，加微信"
分析:
  ✓ 命中 high 关键词: "日赚千元", "稳赚不赔"
  ✓ 命中 medium 关键词: "加微信"
  ✓ 分数: 2×15 + 1×5 = 35
结果:
  风险等级: medium
  风险分数: 35
  提取文本: "日赚千元，稳赚不赔，加微信"
```

---

### 4. 文件检测 (File Detection)

#### 原理

**多格式文档解析 + 内容检测**：

```
上传文件 (TXT/PDF/DOCX)
    ↓
识别文件类型 (后缀)
    ↓
选择对应解析器:
  • TXT/MD/LOG → UTF-8/GBK 解码
  • PDF → PyPDF2 提取文本
  • DOCX → python-docx 提取段落
    ↓
提取完整文本
    ↓
调用内容检测引擎
    ↓
返回风险结果
```

#### 支持格式与解析器

| 格式 | 解析器 | 说明 |
|------|--------|------|
| TXT, MD, LOG | 内置 decode | UTF-8 优先，降级 GBK |
| PDF | PyPDF2 | 提取所有页面文本 |
| DOC, DOCX | python-docx | 提取段落文本 |

#### 实现代码示例

```python
# PDF 解析
import PyPDF2
import io
pdf_reader = PyPDF2.PdfReader(io.BytesIO(file_data))
text = '\n'.join([page.extract_text() for page in pdf_reader.pages])

# DOCX 解析
import docx
doc = docx.Document(io.BytesIO(file_data))
text = '\n'.join([para.text for para in doc.paragraphs])

# 内容检测
level, score, keywords, fraud_types = analyze_content_keywords(text)
```

#### 检测示例

```
上传: report.pdf (内容包含 "投资理财内部消息，高额返利")
解析:
  ✓ 提取文本: "投资理财内部消息，高额返利..."
分析:
  ✓ 命中 high 关键词: "内部消息", "高额返利"
  ✓ 命中 medium 关键词: "投资理财"
  ✓ 分数: 2×15 + 1×5 = 35
结果:
  风险等级: medium
  风险分数: 35
  文件类型: pdf
```

---

## 技术实现原理

### 1. 风险规则引擎集成

除了内置的模式匹配，系统还会查询数据库中管理员配置的 **动态风险规则**：

```python
# 从数据库加载活跃规则
rules = await db.execute(
    select(RiskRule).where(RiskRule.status == 'active')
)

# 正则匹配
for rule in rules:
    pattern = re.compile(rule.pattern, re.IGNORECASE)
    if pattern.search(text):
        matched_rules.append({
            'id': rule.id,
            'name': rule.name,
            'level': rule.level,  # critical/high/medium/low
            'message': rule.message,
            'fraud_type': rule.fraud_type,
        })
```

**规则提升机制**：
- 如果匹配到 `critical` 级别的规则，直接提升为极高风险
- 规则分数优先级高于关键词分数

### 2. 防护建议生成算法

根据风险等级，自动生成分级防护建议：

```python
def generate_suggestions(risk_level: str) -> list[str]:
    if risk_level in ['critical', 'dangerous']:
        return [
            '🚫 强烈建议不要点击或访问',
            '📞 如有疑问请拨打 96110 反诈热线',
            '🛡️ 建议立即通过国家反诈中心APP举报',
        ]
    elif risk_level in ['high', 'suspicious']:
        return [
            '⚠️ 请谨慎对待，核实来源真实性',
            '🔍 建议通过官方渠道验证信息',
            '❌ 不要轻易提供个人信息或转账',
        ]
    # ... 其他级别
```

### 3. 降级策略

当后端检测失败时（如 OCR 未安装），前端会降级到简单逻辑：

```typescript
try {
  // 尝试调用后端 API
  const res = await api.post(endpoints.detect.link, { url: input });
  result = res.data;
} catch (error) {
  // 降级到前端简单判断
  const isUrl = /^https?:\/\//i.test(input);
  const riskLevel = isUrl ? 'warning' : 'safe';
  // ...
}
```

---

## API 接口文档

### 1. 链接检测

```http
POST /api/detect/link
Content-Type: application/json

Request:
{
  "url": "http://bit.ly/abc123"
}

Response:
{
  "code": 0,
  "data": {
    "url": "http://bit.ly/abc123",
    "risk_level": "suspicious",
    "risk_score": 60,
    "reasons": ["短链接服务"],
    "matched_rules": [
      {
        "id": "rule_001",
        "name": "短链接检测",
        "level": "medium",
        "message": "短链接可能隐藏真实目标",
        "fraud_type": "通用"
      }
    ],
    "suggestions": [
      "⚠️ 请谨慎对待，核实来源真实性",
      "🔍 建议通过官方渠道验证信息"
    ]
  },
  "message": "ok"
}
```

### 2. 内容检测

```http
POST /api/detect/content
Content-Type: application/json

Request:
{
  "content": "你的账户存在异常，需配合调查立即转账"
}

Response:
{
  "code": 0,
  "data": {
    "content": "你的账户存在异常，需配合调查立即转账",
    "risk_level": "critical",
    "risk_score": 90,
    "matched_keywords": ["配合调查", "立即转账"],
    "matched_rules": [...],
    "fraud_types": ["冒充公检法"],
    "suggestions": [
      "🚫 强烈建议不要点击或访问",
      "📞 如有疑问请拨打 96110 反诈热线"
    ]
  }
}
```

### 3. 图片检测

```http
POST /api/detect/image
Content-Type: multipart/form-data

Request:
file: <image file>

Response:
{
  "code": 0,
  "data": {
    "filename": "screenshot.png",
    "extracted_text": "日赚千元，稳赚不赔...",
    "risk_level": "high",
    "risk_score": 45,
    "matched_keywords": ["日赚千元", "稳赚不赔"],
    "suggestions": [...]
  }
}
```

### 4. 文件检测

```http
POST /api/detect/file
Content-Type: multipart/form-data

Request:
file: <document file>

Response:
{
  "code": 0,
  "data": {
    "filename": "report.pdf",
    "file_type": "pdf",
    "extracted_text": "投资理财，高额返利...",
    "risk_level": "medium",
    "risk_score": 35,
    "matched_keywords": ["投资理财", "高额返利"],
    "suggestions": [...]
  }
}
```

---

## 前端集成

### 1. API 端点配置

```typescript
// apiService.ts
export const endpoints = {
  detect: {
    link: '/detect/link',
    content: '/detect/content',
    image: '/detect/image',
    file: '/detect/file',
  },
};
```

### 2. Home.tsx 检测面板

**四个 Tab 切换**：

```tsx
const [activeDetectTab, setActiveDetectTab] = useState('link');
const [detectInput, setDetectInput] = useState('');
const [selectedFile, setSelectedFile] = useState<File | null>(null);

// 文本输入 (link/content)
<input value={detectInput} onChange={...} />

// 文件上传 (image/file)
<input type="file" onChange={e => setSelectedFile(e.target.files[0])} />
```

### 3. 检测逻辑

```typescript
const handleDetect = async () => {
  if (activeDetectTab === 'link') {
    const res = await api.post(endpoints.detect.link, { url: detectInput });
    // 处理结果...
  } else if (activeDetectTab === 'image') {
    const formData = new FormData();
    formData.append('file', selectedFile);
    const res = await fetch('/api/detect/image', {
      method: 'POST',
      body: formData,
    });
    // 处理结果...
  }
};
```

### 4. 结果展示

```tsx
{detectionResults.map(record => (
  <div className="detection-item">
    <span>{record.url}</span>
    <Chip color={riskColor(record.risk)}>
      {riskLabel(record.risk)}
    </Chip>
    <span>{record.time}</span>
  </div>
))}
```

---

## 部署与依赖

### 1. Python 依赖安装

```bash
cd backend
pip install -r requirements.txt
```

**requirements.txt 内容**：

```txt
# 核心框架
fastapi==0.115.6
uvicorn[standard]==0.34.0
sqlalchemy==2.0.36
pydantic==2.10.3

# 图片 OCR
Pillow==10.4.0
pytesseract==0.3.13

# 文档解析
PyPDF2==3.0.1
python-docx==1.1.2
```

### 2. 系统依赖 (OCR)

**Ubuntu/Debian**：
```bash
sudo apt update
sudo apt install tesseract-ocr tesseract-ocr-chi-sim
```

**macOS**：
```bash
brew install tesseract tesseract-lang
```

**Windows**：
```powershell
choco install tesseract
# 或下载安装包: https://github.com/UB-Mannheim/tesseract/wiki
```

**验证安装**：
```bash
tesseract --version
# Tesseract Open Source OCR Engine v5.x.x
```

### 3. 启动后端

```bash
cd backend
uvicorn main:app --host 0.0.0.0 --port 2350 --reload
```

### 4. 启动前端

```bash
cd reactProject
npm install
npm run dev
```

访问: `http://localhost:2300`

---

## 总结

### 核心优势

1. **多层防护**：模式匹配 + 规则引擎 + 数据库动态规则
2. **智能识别**：OCR 图片识别 + 多格式文档解析
3. **实时更新**：管理员可通过后台动态添加风险规则
4. **降级策略**：后端失败时前端自动降级，保证可用性
5. **用户友好**：文件拖拽上传 + 实时检测 + 详细建议

### 技术亮点

- **正则引擎**：高效模式匹配，支持复杂规则
- **分级评分**：critical/high/medium 分级关键词，精准评估
- **OCR 集成**：Tesseract 中英文混合识别
- **文档解析**：PDF/Word 全文提取
- **异步架构**：FastAPI 异步处理，高并发性能

---

**开发者**: 智盾反诈团队  
**文档版本**: v1.0  
**更新时间**: 2026-06-11
