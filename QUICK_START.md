# 🚀 风险检测功能快速使用指南

## 一、安装依赖

### 1. 后端 Python 依赖

```bash
cd backend
pip install -r requirements.txt
```

### 2. 系统依赖（图片 OCR 功能）

**Windows:**
```powershell
# 使用 Chocolatey
choco install tesseract

# 或下载安装包
https://github.com/UB-Mannheim/tesseract/wiki
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt update
sudo apt install tesseract-ocr tesseract-ocr-chi-sim
```

**macOS:**
```bash
brew install tesseract tesseract-lang
```

**验证安装:**
```bash
tesseract --version
```

---

## 二、启动服务

### 1. 启动后端
```bash
cd backend
uvicorn main:app --host 0.0.0.0 --port 2350 --reload
```

### 2. 启动前端
```bash
cd reactProject
npm install
npm run dev
```

访问: http://localhost:2300

---

## 三、使用功能

### 首页风险检测面板

1. **链接检测**
   - 输入可疑链接（如：`http://bit.ly/abc123`）
   - 点击「立即检测」
   - 查看风险等级（安全/可疑/高风险）

2. **内容检测**
   - 切换到「内容检测」Tab
   - 粘贴可疑文本（短信、聊天记录等）
   - 查看匹配的风险关键词

3. **图片检测**
   - 切换到「图片检测」Tab
   - 点击上传区域选择图片（JPG/PNG/GIF）
   - 系统自动 OCR 识别文字并检测风险

4. **文件检测**
   - 切换到「文件检测」Tab
   - 上传文档（TXT/PDF/DOCX）
   - 系统提取文本内容并分析风险

### 举报页面（/report）

- 提供更详细的检测结果
- 显示匹配规则、风险分数
- 引导用户到官方举报渠道

---

## 四、API 测试

### 使用 curl 测试

**1. 链接检测**
```bash
curl -X POST http://localhost:2350/api/detect/link \
  -H "Content-Type: application/json" \
  -d '{"url":"http://192.168.1.1/login"}'
```

**2. 内容检测**
```bash
curl -X POST http://localhost:2350/api/detect/content \
  -H "Content-Type: application/json" \
  -d '{"content":"立即转账到安全账户，配合调查"}'
```

**3. 图片检测**
```bash
curl -X POST http://localhost:2350/api/detect/image \
  -F "file=@screenshot.png"
```

**4. 文件检测**
```bash
curl -X POST http://localhost:2350/api/detect/file \
  -F "file=@document.pdf"
```

---

## 五、检测原理速览

### 链接检测
- ✅ 白名单检查（gov.cn 等官方域名）
- ⚠️ 黑名单模式匹配（短链接、钓鱼特征）
- 🔍 异常检测（IP 直连、超长域名）

### 内容检测
- 🔴 **Critical 关键词**（30分/个）：安全账户、公检法、立即转账
- 🟠 **High 关键词**（15分/个）：刷单、高额返利、稳赚不赔
- 🟡 **Medium 关键词**（5分/个）：免费领取、添加微信

### 图片检测
```
图片上传 → OCR 文字提取 → 内容风险检测
```

### 文件检测
```
文件上传 → 格式识别 → 文本解析 → 内容风险检测
支持: TXT, PDF, DOCX
```

---

## 六、常见问题

### Q1: 图片检测提示 OCR 未启用？
**A:** 需要安装 tesseract-ocr 系统依赖（见上方安装说明）

### Q2: 文件检测不支持某格式？
**A:** 当前支持 TXT/PDF/DOCX，其他格式会提示「暂不支持」

### Q3: 如何添加自定义风险规则？
**A:** 登录管理后台 → 风险规则引擎 → 新增规则

### Q4: 检测失败怎么办？
**A:** 前端自动降级到简单逻辑，保证基本可用

---

## 七、文件结构

```
backend/
├── routers/
│   └── detect.py          # 风险检测路由（新增）
├── main.py                # 注册 detect_router
└── requirements.txt       # 添加了 Pillow、pytesseract 等

reactProject/src/
├── shared/services/
│   └── apiService.ts      # 添加 endpoints.detect
└── app/components/pages/
    ├── Home.tsx           # 集成四种检测（已升级）
    └── Report.tsx         # 复用后端检测 API
```

---

## 八、下一步优化

1. **实时检测**：输入时自动检测（防抖）
2. **批量检测**：支持多个链接/文件批量上传
3. **历史记录**：保存检测历史到数据库
4. **AI 增强**：接入大模型识别更复杂的诈骗话术
5. **云端规则库**：定期从云端同步最新风险规则

---

**完整原理说明**: 查看 `RISK_DETECTION.md`

**开发者**: 智盾反诈团队  
**版本**: v1.0
