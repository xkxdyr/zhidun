# 智盾反诈（zhidun）

> 基于 AI 视觉的反诈教育平台：提供链接 / 内容 / 图片 / 文件四重风险检测，结合 AI 视觉模型与反诈规则引擎，帮助用户识别诈骗风险，并提供知识学习、情景演练与互动激励体系。

## ✨ 功能特性

- **四重风险检测**
  - 链接检测：白名单 / 黑名单 / 异常特征（IP 直连、超长域名、短链等）
  - 内容检测：基于分级关键词（Critical / High / Medium）的风险打分
  - 图片检测：上传图片 → OCR 文字提取 → 内容风险识别
  - 文件检测：支持 TXT / PDF / DOCX 文本提取与风险分析
- **AI 视觉能力**
  - 人脸安全检测（ResNet-10 SSD DNN 模型，权重自动下载）
  - 视觉风控模型（OpenCV + ONNX Runtime，支持 GPU 加速）
- **学习与服务**
  - 反诈知识库、互动学习、情景演练（scenario）
  - 用户积分 / 任务 / 排行榜 / 徽章墙、反诈商城（shop）
  - 校园管理（campus）、通知（notification）、邀请系统（invite）
- **管理后台**：用户管理、风险规则引擎、校园 / 通知等后台配置
- **多端覆盖**：React Web 前端 + uni-app 移动端（H5 / 小程序 / App）
- **身份认证**：JWT（access token）

## 🛠 技术栈

**后端（`backend/`）**
- FastAPI + Uvicorn（端口 `2350`）
- SQLAlchemy 2.0（异步）+ SQLite（默认，零配置）/ 可选 MySQL
- Pydantic、python-jose（JWT）、passlib / bcrypt
- AI 视觉：OpenCV（`opencv-python-headless`）、ONNX Runtime（GPU 可选）
- OCR：Pillow + pytesseract（需系统 Tesseract）
- 文档解析：PyPDF2、python-docx

**前端（`reactProject/`）**
- React 18 + Vite 6 + TypeScript
- Tailwind CSS 4 + Radix UI / shadcn 风格组件 + MUI 7
- React Router 7、Recharts（图表）、Motion（动画）、lucide-react（图标）
- 开发端口 `2300`，已配置 `/api`、`/uploads` 代理到后端 `2350`

**移动端（`uniappProject/`）**
- uni-app（Vue 3），可编译到 H5 / 微信小程序 / App
- 使用 HBuilderX 开发

**部署**
- Nginx 反向代理 + PM2 守护进程（详见 [DEPLOY_GUIDE.md](./DEPLOY_GUIDE.md)）

## 📁 目录结构

```
zhidun/
├── backend/              # FastAPI 后端（端口 2350）
│   ├── main.py           # 应用入口（启动时自动建表 + 写入种子数据）
│   ├── config.py         # 配置（支持 .env 覆盖）
│   ├── database.py       # SQLAlchemy 异步引擎
│   ├── models/           # 数据模型
│   ├── routers/          # 路由：auth/user/detect/vision/shop/admin/...
│   ├── schemas.py        # Pydantic 模型
│   ├── seed.py           # 种子数据
│   └── requirements.txt
├── reactProject/         # React + Vite 前端（端口 2300）
├── uniappProject/        # uni-app 移动端
├── schema.sql            # MySQL 切换用建表语句
├── er_diagram.html       # ER 关系图
├── DEPLOY_GUIDE.md       # 宝塔面板部署教程
├── QUICK_START.md        # 快速使用指南
├── RISK_DETECTION.md     # 风险检测原理说明
├── IMPLEMENTATION_SUMMARY.md
├── VISION_MODULE_PLAN.md
└── ICON_ASSETS_SPEC.md
```

## 📋 环境要求

- **Python** 3.10+
- **Node.js** 18+
- （可选）**Tesseract OCR**：图片 / 文件文字识别需要
  - Windows：`choco install tesseract` 或下载安装包
  - Ubuntu/Debian：`sudo apt install tesseract-ocr tesseract-ocr-chi-sim`
  - macOS：`brew install tesseract tesseract-lang`
- （可选）**NVIDIA GPU + CUDA**：ONNX Runtime GPU 加速
- 数据库：默认 SQLite（零配置）；高并发可切换 MySQL

## 🚀 本地运行

### 1. 后端

```bash
cd backend
pip install -r requirements.txt
# 可选：新建 .env 覆盖配置（SECRET_KEY、CORS_ORIGINS、DATABASE_URL 等）
python -m uvicorn main:app --host 0.0.0.0 --port 2350 --reload
```

- 接口文档（Swagger）：http://localhost:2350/docs
- 启动时会**自动创建数据库表并写入种子数据**，无需手动 migrate
- 根路径健康检查返回：`{"service":"智盾反诈 API","version":"1.0.0","status":"running"}`

### 2. 前端（Web）

```bash
cd reactProject
npm install
npm run dev
```

- 访问 http://localhost:2300 （Vite 已将 `/api`、`/uploads` 代理到后端 `2350`）

### 3. 移动端（uni-app）

使用 **HBuilderX** 打开 `uniappProject/` 目录，运行到浏览器 / 微信小程序 / App。

### 4. 一键启动（Windows）

双击根目录 `start_demo02.bat` 可同时拉起前后端（前端 `2300` + 后端 `2350`，后端带崩溃自动重启看门狗）。

## 📦 部署

详见 [DEPLOY_GUIDE.md](./DEPLOY_GUIDE.md)：宝塔面板 + Nginx 反向代理 + PM2 守护，支持 SQLite / MySQL 切换。

## 📄 许可证

未声明。如需开源请补充 `LICENSE` 文件。

---

开发团队：智盾反诈团队 · v1.0
