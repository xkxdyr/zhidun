# 宝塔面板部署完整教程

## 项目结构

```
demo02/
├── backend/          # FastAPI 后端（端口 2350）
├── reactProject/     # React + Vite 前端（构建后为静态文件）
└── DEPLOY_GUIDE.md   # 本教程
```

- 后端 API 路径统一以 `/api` 开头
- 前端使用相对路径请求 API → Nginx 反向代理到后端
- 默认数据库：SQLite（文件存储，无需额外安装 MySQL）

---

## 一、服务器环境准备

### 1.1 登录宝塔面板 → 软件商店，安装以下软件：

| 软件 | 版本要求 | 用途 |
|------|---------|------|
| Nginx | 1.20+ | Web 服务器 + 反向代理 |
| MySQL | 5.7+ (可选) | 如需切换数据库才装 |
| Python 项目管理器 | 2.0+ | 管理 Python 项目和虚拟环境 |
| PM2 管理器 | 最新版 | 守护后端进程 |
| Node.js 版本管理器 | 18+ | 构建前端 |

### 1.2 添加网站

1. 宝塔面板 → **网站** → **添加站点**
2. 域名：填写你的域名（没有域名可填服务器公网 IP）
3. 根目录：先默认 `/www/wwwroot/你的域名`，后面会修改
4. PHP 版本：选择「纯静态」
5. 点击「提交」

---

## 二、上传项目文件

### 方式一：Git 克隆（推荐)

```bash
# SSH 连接服务器后执行
cd /www/wwwroot/
git clone <你的 Git 仓库地址> demo02
```

### 方式二：宝塔文件管理上传

1. 本地将 `demo02` 文件夹压缩为 `.zip`
2. 宝塔 → **文件** → 进入 `/www/wwwroot/`
3. 上传并解压

---

## 三、后端部署（FastAPI）

### 3.1 创建 .env 环境变量

在 `/www/wwwroot/demo02/backend/` 下新建 `.env` 文件：

```ini
# ============ JWT 密钥 ============
# 务必修改为随机字符串！可以用 openssl rand -hex 32 生成
SECRET_KEY=你的随机密钥-务必修改-change-me

# ============ 数据库 ============
# SQLite 最简单，文件直接存在 backend 目录
DATABASE_URL=sqlite+aiosqlite:////www/wwwroot/demo02/backend/data.db

# ============ CORS 允许的前端域名 ============
# 多个用逗号分隔，生产环境写你的实际域名
CORS_ORIGINS=https://你的域名,http://你的域名

# ============ 服务端口 ============
SERVER_PORT=2350

# ============ AI 请求超时（秒） ============
AI_REQUEST_TIMEOUT=60.0

# ============ 日志级别 ============
LOG_LEVEL=INFO
```

> **安全提醒**：生成随机密钥的命令：
> ```bash
> python3 -c "import secrets; print(secrets.token_hex(32))"
> ```

### 3.2 安装 Python 依赖

```bash
cd /www/wwwroot/demo02/backend

# 创建虚拟环境
python3 -m venv venv

# 激活虚拟环境
source venv/bin/activate

# 升级 pip
pip install --upgrade pip

# 安装依赖
pip install -r requirements.txt
```

**常见问题**：

如果 `pytesseract` 安装报错，需要先装系统 OCR 库：
```bash
# CentOS/RHEL
yum install tesseract tesseract-langpack-chi-sim -y

# Ubuntu/Debian
apt install tesseract-ocr tesseract-ocr-chi-sim -y
```

### 3.3 设置文件权限

```bash
cd /www/wwwroot/demo02/backend
# 确保 uploads 目录可写
mkdir -p uploads
chmod 755 uploads
# 确保 SQLite 数据库文件目录可写
chmod 755 .
```

### 3.4 测试启动

```bash
cd /www/wwwroot/demo02/backend
source venv/bin/activate
python main.py
```

看到以下输出说明成功：
```
INFO:     Started server process
INFO:     Waiting for application startup.
INFO:     应用启动完成，端口: 2350
INFO:     Uvicorn running on http://0.0.0.0:2350
```

用浏览器访问 `http://你的IP:2350/`，应返回：
```json
{"service": "智盾反诈 API", "version": "1.0.0", "status": "running"}
```

`Ctrl+C` 停止测试进程。

### 3.5 使用 PM2 守护后端进程

```bash
cd /www/wwwroot/demo02/backend

# 使用虚拟环境中的 python
pm2 start main.py \
  --name shield-backend \
  --interpreter ./venv/bin/python3 \
  --log /www/wwwroot/demo02/backend/logs/pm2.log \
  --time

# 保存 PM2 进程列表（重启服务器后自动恢复）
pm2 save

# 设置开机自启
pm2 startup
# 执行上面命令输出的那一行 sudo 命令
```

**PM2 常用命令**：
```bash
pm2 list              # 查看所有进程
pm2 logs shield-backend  # 查看日志
pm2 restart shield-backend  # 重启
pm2 stop shield-backend    # 停止
pm2 delete shield-backend  # 删除
```

---

## 四、前端部署（React + Vite）

### 4.1 安装依赖并构建

```bash
cd /www/wwwroot/demo02/reactProject

# 安装依赖
npm install

# 生产构建
npm run build
```

构建完成后会生成 `dist/` 目录，这就是静态文件。

### 4.2 将构建产物移到网站目录

```bash
# 创建网站根目录
mkdir -p /www/wwwroot/你的域名

# 复制构建产物
cp -r /www/wwwroot/demo02/reactProject/dist/* /www/wwwroot/你的域名/
```

或者直接在宝塔面板的网站设置中，将「网站目录」指向：
```
/www/wwwroot/demo02/reactProject/dist
```

---

## 五、配置 Nginx

### 5.1 修改网站配置

宝塔面板 → **网站** → 点击你的域名 → **配置文件**，替换为以下内容：

```nginx
server {
    listen 80;
    server_name 你的域名;  # 或服务器IP
    index index.html;

    # ==================== 前端静态文件 ====================
    root /www/wwwroot/demo02/reactProject/dist;

    # Gzip 压缩
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml text/javascript
               application/json application/javascript application/xml+rss
               application/x-javascript image/svg+xml;

    # 静态资源缓存（带 hash 的文件长期缓存）
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # ==================== API 反向代理到后端 ====================
    location /api/ {
        proxy_pass http://127.0.0.1:2350;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 超时设置（AI 对话可能耗时长）
        proxy_read_timeout 120s;
        proxy_connect_timeout 10s;

        # 文件上传大小限制
        client_max_body_size 20m;
    }

    # ==================== 文件上传目录代理 ====================
    location /uploads/ {
        proxy_pass http://127.0.0.1:2350;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # ==================== SPA 路由回退 ====================
    # 所有非文件请求都返回 index.html（React Router 用）
    location / {
        try_files $uri $uri/ /index.html;
    }

    # ==================== 日志 ====================
    access_log /www/wwwlogs/你的域名.log;
    error_log /www/wwwlogs/你的域名.error.log;
}
```

### 5.2 放行端口

宝塔面板 → **安全** → 添加端口规则：

| 端口 | 协议 | 说明 |
|------|------|------|
| 80 | TCP | HTTP 网站访问 |
| 443 | TCP | HTTPS（配置 SSL 后开启） |

**同时去云服务器控制台**（腾讯云/阿里云等）的「安全组」中放行以上端口。

### 5.3 重载 Nginx

配置修改后，宝塔面板会自动提示重载，点击「重载配置」即可。

---

## 六、配置 HTTPS（强烈推荐）

宝塔面板 → **网站** → 点击你的域名 → **SSL** → **Let's Encrypt**：

1. 选择「文件验证」
2. 勾选你的域名
3. 点击「申请」

申请成功后开启「强制 HTTPS」。

申请 SSL 后，Nginx 配置会自动添加 443 端口的 server 块，无需手动修改。

---

## 七、验证部署

### 7.1 检查后端

```bash
# 检查 PM2 进程状态
pm2 status

# 检查后端 API
curl http://127.0.0.1:2350/
# 应返回：{"service":"智盾反诈 API","version":"1.0.0","status":"running"}

# 检查健康检查
curl http://127.0.0.1:2350/api/health
# 应返回：{"status":"ok","database":"connected",...}
```

### 7.2 检查前端

浏览器访问 `https://你的域名`（或 `http://你的IP`），应看到前端页面。

### 7.3 检查 API 代理

浏览器访问 `https://你的域名/api/health`，应返回健康检查 JSON。

---

## 八、常见问题排查

### 问题 1：访问前端页面空白/404

**原因**：SPA 路由回退未生效

**解决**：检查 Nginx 配置中 `try_files $uri $uri/ /index.html;` 是否存在。

### 问题 2：API 请求返回 502

**原因**：后端未启动或端口不对

**排查**：
```bash
pm2 status                    # 确认进程在运行
netstat -tlnp | grep 2350     # 确认端口在监听
pm2 logs shield-backend       # 查看后端日志
```

### 问题 3：CORS 跨域错误

**原因**：前端域名不在 CORS 白名单

**解决**：修改 `backend/.env` 中的 `CORS_ORIGINS`，添加你的实际域名，然后重启后端：
```bash
pm2 restart shield-backend
```

### 问题 4：文件上传失败

**原因**：uploads 目录无写入权限

**解决**：
```bash
chmod -R 755 /www/wwwroot/demo02/backend/uploads
chown -R www:www /www/wwwroot/demo02/backend/uploads
```

### 问题 5：Nginx 报 413 Request Entity Too Large

**原因**：上传文件超过 Nginx 默认限制

**解决**：在 Nginx 配置的 `server` 块中添加：
```nginx
client_max_body_size 50m;
```

### 问题 6：Python 模块找不到

**原因**：PM2 使用的不是 venv 中的 Python

**解决**：确认 PM2 启动命令中的 `--interpreter` 指向虚拟环境：
```bash
pm2 delete shield-backend
pm2 start main.py --name shield-backend --interpreter /www/wwwroot/demo02/backend/venv/bin/python3
pm2 save
```

### 问题 7：数据库文件被锁定（SQLite）

**原因**：SQLite 不支持高并发写入

**解决**：如果并发高，建议切换到 MySQL：
1. 宝塔安装 MySQL
2. 创建数据库 `shield_antifraud`
3. 修改 `.env`：
```ini
DATABASE_URL=mysql+aiomysql://用户名:密码@127.0.0.1:3306/shield_antifraud
```
4. `pip install aiomysql` 后重启后端

---

## 九、更新部署

后续代码更新时：

```bash
cd /www/wwwroot/demo02

# 拉取最新代码
git pull

# 更新后端
cd backend
source venv/bin/activate
pip install -r requirements.txt  # 有新增依赖时执行
pm2 restart shield-backend
pm2 logs shield-backend --lines 50  # 检查日志确认启动正常

# 更新前端
cd ../reactProject
npm install                       # 有新增依赖时执行
npm run build
# Nginx 指向的 dist 目录已自动更新，无需额外操作
```

---

## 十、部署完成清单

- [ ] 服务器安装 Nginx + Python 3.10+ + Node.js 18+ + PM2
- [ ] 项目文件上传到 `/www/wwwroot/demo02/`
- [ ] 后端 `.env` 配置（SECRET_KEY、CORS 等）
- [ ] Python 虚拟环境 + 依赖安装
- [ ] PM2 守护后端进程（端口 2350）
- [ ] 前端 `npm run build` 构建
- [ ] Nginx 配置 API 反向代理 + SPA 路由
- [ ] 云服务器安全组放行 80/443 端口
- [ ] 配置 HTTPS（Let's Encrypt 免费证书）
- [ ] 浏览器验证前端 + API 均正常工作
