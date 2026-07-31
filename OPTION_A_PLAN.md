# 工业产品外观缺陷检测系统 — 开发规格书（方向A）

> **赛题**：2026 睿抗 CAIR — AI 视觉应用赛（选拔赛）
> **方向**：形态 A — 自动化流转类（工业质检）
> **项目**：独立新项目（不与 demo02 共存）
> **约束**：离线 ONNX 推理、目标检测（YOLO）、传送带联动、1 天工期

---

## 〇、赛题对标

| 赛题要求 | 实现 | 达标 |
|---------|------|:--:|
| 深度学习视觉算法 | YOLOv8n/Ultralytics → ONNX 目标检测 | ✅ |
| 离线禁云 API | ONNX Runtime 本地推理 | ✅ |
| ① 评估报告(mAP/Loss曲线) | 训练产出的 results.csv + mAP 指标 | ✅ |
| ② 摄像头推理+自动截取20张 | 实时检测框标注 + 自动保存 | ✅ |
| ③ 界面展示20张+逐张判定+自动算分 | 缩略图网格 + 专家评分面板 | ✅ |
| A档：缩略图回看 | 检测框标注的缩略图网格 | ✅ |
| A档：专家评审+自动统计 | 逐张判定正确×1.75，自动算分 | ✅ |
| 180s 时限 | 倒计时面板 | ✅ |
| 完整 GUI | Web 全栈 React+FastAPI | ✅ |

**场景定位**：模拟产线传送带上的工业零件外观缺陷检测，摄像头固定机位拍摄传送带上连续通过的目标，实时标注缺陷位置（划痕/裂纹/凹坑/毛刺），并在评审模式下统计检测准确度。

---

## 一、文件清单

```
industry_project/
├── backend/
│   ├── main.py                    [FastAPI 入口]
│   ├── config.py                  [配置：端口 2360]
│   ├── database.py                [SQLite + SQLAlchemy]
│   ├── requirements.txt           [onnxruntime opencv-python-headless pillow]
│   ├── models/
│   │   ├── __init__.py            [模型导入]
│   │   └── detection.py           [DetectionResult 表]
│   ├── services/
│   │   ├── __init__.py
│   │   ├── detection_engine.py    [ONNX YOLO 推理引擎]
│   │   └── report_service.py      [评估报告解析]
│   ├── routers/
│   │   ├── __init__.py
│   │   └── detection.py           [9 个 API 接口]
│   ├── models_data/               [训练产出目录]
│   │   ├── model.onnx
│   │   ├── labels.json            ["无缺陷","划痕","裂纹","凹坑","毛刺"]
│   │   ├── results.csv
│   │   └── confusion_matrix.json
│   ├── uploads/detection_screenshots/ [截图保存目录]
│   └── train/
│       └── train_yolo.py          [训练脚本]
│
├── frontend/                      [Vite + React + TypeScript]
│   ├── package.json
│   ├── vite.config.ts             [代理 /api → 2360]
│   └── src/
│       ├── App.tsx
│       ├── pages/
│       │   ├── DetectionLayout.tsx  [布局壳]
│       │   ├── DetectionDemo.tsx    [实时检测+截图]
│       │   ├── DetectionGallery.tsx [截图回看]
│       │   ├── DetectionJudge.tsx   [专家逐张评分]
│       │   └── DetectionReport.tsx  [评估报告]
│       └── services/api.ts         [API 封装]
```

---

## 二、数据库模型 — models/detection.py

```python
from sqlalchemy import Column, String, Integer, Float, Text
from database import Base

class DetectionResult(Base):
    __tablename__ = "detection_results"
    id = Column(String(32), primary_key=True)       # uuid4 hex[:12]
    filename = Column(String(200), default="")
    filepath = Column(String(500), default="")       # uploads/detection_screenshots/xxx.jpg
    detections_json = Column(Text, default="[]")     # [{"class_id":1,"label":"划痕","conf":0.92,"bbox":[x1,y1,x2,y2]},...]
    detection_count = Column(Integer, default=0)      # 检测到的目标数量
    inference_time_ms = Column(Float, default=0.0)
    expert_judgment = Column(String(20), default="")  # "" / "correct" / "incorrect"
    created_at = Column(String(20), default="")
```

---

## 三、ONNX 检测引擎 — services/detection_engine.py

**核心设计**：YOLOv8n ONNX 推理 + 单例模式 + Mock 降级

**预处理链路**（YOLOv8 标准）：
```
bytes → cv2.imdecode(BGR) → cvtColor(BGR→RGB)
→ resize(640,640) / 255.0
→ transpose(2,0,1) → expand_dims(0) → (1,3,640,640) float32
```

**后处理（NMS + 框解码）**：
```
outputs → sigmoid(obj) + class_softmax → 置信度阈值 0.25
→ NMS(IoU=0.45) → 筛选 top_k=100
→ 返回 [{class_id, label, confidence, bbox}]
```

**Mock 模式**（无模型文件时）：
```
随机 0~3 个目标，bbox 在图像范围内随机，class_id 随机 0~4
→ 模拟划痕/裂纹/凹坑/毛刺检测
```

**VisionEngine 类骨架**：
```python
class DetectionEngine:
    def __init__(self):
        model_path = os.path.join(MODELS_DATA_DIR, "model.onnx")
        self.mock = not os.path.exists(model_path)
        if not self.mock:
            self.session = ort.InferenceSession(model_path,
                providers=['CPUExecutionProvider'])
            self.input_name = self.session.get_inputs()[0].name
        self.labels = json.load(open(os.path.join(MODELS_DATA_DIR, "labels.json")))
        self.img_size = 640

    def detect(self, image_bytes: bytes) -> dict:
        """返回检测结果"""
        t0 = time.time()
        if self.mock:
            detections = _mock_detect()
            elapsed = random.uniform(20, 40)
        else:
            input_tensor = preprocess(image_bytes, self.img_size)
            outputs = self.session.run(None, {self.input_name: input_tensor})
            detections = postprocess(outputs[0], self.labels, conf_thresh=0.25, iou_thresh=0.45)
            elapsed = (time.time() - t0) * 1000
        return {
            "detections": detections,
            "count": len(detections),
            "inference_time_ms": round(elapsed, 1)
        }

    def draw_boxes(self, image_bytes, detections):
        """在图片上绘制检测框 + 标签（返回 JPEG bytes）"""
        img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
        for d in detections:
            x1,y1,x2,y2 = map(int, d["bbox"])
            cv2.rectangle(img, (x1,y1), (x2,y2), (0,0,255), 2)
            cv2.putText(img, f'{d["label"]} {d["confidence"]:.2f}',
                       (x1, y1-8), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0,0,255), 1)
        _, buf = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 90])
        return buf.tobytes()
```

---

## 四、评估报告服务 — services/report_service.py

读取训练产出的 `results.csv` 和 `confusion_matrix.json`，返回：

```python
{
  "metrics": {
    "mAP50": 0.912,
    "mAP50_95": 0.745,
    "precision": 0.93,
    "recall": 0.89,
    "epochs": 60
  },
  "loss_curve": [
    {"epoch": 1, "train_box_loss": 1.25, "val_box_loss": 1.18, "train_cls_loss": 0.85, "val_cls_loss": 0.82},
  ],
  "map_curve": [
    {"epoch": 1, "mAP50": 0.35, "mAP50_95": 0.22},
  ],
  "confusion_matrix": [
    [45, 1, 0, 2, 0],   # 真实:无缺陷 → 预测分布
    [0, 38, 2, 0, 0],   # 真实:划痕
    [0, 1, 40, 1, 0],   # 真实:裂纹
    [1, 0, 0, 37, 2],   # 真实:凹坑
    [0, 0, 1, 1, 36],   # 真实:毛刺
  ]
}
```

---

## 五、API 路由 — routers/detection.py

- 前缀 `/api/detection`
- 不加 JWT 认证
- 统一响应 `{"code": 0, "data": {...}, "message": "success"}`

| # | 方法 | 路径 | 功能 | 请求 | 响应 data 关键字段 |
|---|------|------|------|------|------------------|
| 1 | GET | `/model-info` | 模型元信息 | - | `{model_type, labels[], num_classes, input_size, framework}` |
| 2 | POST | `/detect` | 单帧检测 | FormData:`file` | `{detections[], count, inference_time_ms, annotated_image_base64}` |
| 3 | POST | `/screenshots` | 保存截图 | FormData:`file+detections_json+inference_time_ms` | `{id, filename}` |
| 4 | GET | `/screenshots` | 截图列表 | - | `{items[], total, model_label}` |
| 5 | GET | `/screenshots/{id}` | 单张详情 | path id | 完整字段含 annotated 图片 |
| 6 | DELETE | `/screenshots` | 清空全部 | - | `{deleted_count}` |
| 7 | PUT | `/expert-score/{id}` | 更新判定 | `{judgment:"correct"\|"incorrect"}` | 更新后 item |
| 8 | GET | `/expert-summary` | 评分汇总 | - | `{total, judged, correct, incorrect, score, max_score:35.0, details[]}` |
| 9 | GET | `/report` | 评估报告 | - | `{metrics, loss_curve[], map_curve[], confusion_matrix}` |

**评分计算**：接口 8 `score = correct × 1.75`，满分 35.00

---

## 六、前端页面详设

### 6.1 DetectionLayout.tsx — 布局壳

```
┌───────────────────────────────────────────┐
│ ⚙️ 工业缺陷检测系统             [模式指示] │ ← AppBar
├────────┬──────────────────────────────────┤
│ 📷 实时 │ <Outlet />                      │ ← Drawer(220px 深色) + 主体
│ 🖼️ 图库 │                                  │
│ 🔍 评审 │                                  │
│ 📊 报告 │                                  │
├────────┴──────────────────────────────────┤
│ 模型: YOLOv8n | 类别: 5 | ONNX 模式        │ ← 底部状态栏
└───────────────────────────────────────────┘
```

- `MUI Drawer`（variant="permanent"，220px）+ `NavLink` 高亮当前路由
- 全局 **DetectionContext** 提供 `modelInfo` + `screenshotCount`
- onMount 调 `GET /model-info`，30s 轮询 `GET /screenshots` 更新计数
- 底部栏：模型名 + 类别数 + 模式指示

### 6.2 DetectionDemo.tsx — 实时检测+截图

**状态**：
```ts
stream: MediaStream | null
lastDetections: Detection[]
annotatedFrame: string | null     // base64 标注后图片
screenshots: ScreenshotItem[]
autoCapture: boolean
captureCount: number
countdown: number                  // 初始 180s
cameraError: string | null
```

**布局**：
```
┌────────────────────┬──────────────┐
│ [video 实时画面]     │ 检测结果      │
│ [canvas 标注叠加]    │ 划痕 0.92   │
│   ┌─划痕────┐       │ 裂纹 0.87   │
│   │ □   □   │       │ 凹坑 0.65   │
│   │  □ □    │       │ 共 3 处缺陷  │
│   │    □    │       │ 耗时 28.5ms │
│   └─────────┘       │             │
│                     │ [手动截取]   │
│ [缺陷标注: 红框+标签] │ [自动采集 🟢]│
│                     │ 5/20   165s │
│ □□□□□□□□□□□□ 缩略条  │ [完成采集]   │
└────────────────────┴──────────────┘
```

**核心行为**：
1. **摄像头初始化**：`getUserMedia({video: {width:640, height:480}})`
2. **实时检测循环**：每 200ms canvas 截帧 → `POST /detect` → canvas 绘制检测框 → 更新 fps
3. **Canvas 标注**：每个检测目标画红色矩形框 + 左上角标签（类别+置信度）
4. **手动截取**：按钮 → canvas 帧 + 标注 → `POST /screenshots` → 追加缩略条
5. **自动采集**：每 2s 自动截，满 20 或超时自动停
6. **完成采集**：MUI Dialog 确认 → 跳转图库页

### 6.3 DetectionGallery.tsx — 截图回看

```
┌──────────────────────────────────────────┐
│ 检测图库 (20/20)  [清空重采] [进入评审]    │
├──────────────────────────────────────────┤
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐│
│ │[带框图] │ │[带框图] │ │[带框图] │ │[带框图] ││  4 列 Grid
│ │检测:3处 │ │检测:1处 │ │检测:0处 │ │检测:2处 ││  200×150px
│ └────────┘ └────────┘ └────────┘ └────────┘│  检测框直接渲染在缩略图上
│ ... 5 行 × 4 列 = 20 张                     │
└──────────────────────────────────────────┘
```

- onMount `GET /screenshots`
- 缩略图已含检测框标注（由后端 detect 接口返回 annotated image）
- 点击 → MUI Dialog：大图（含检测框）+ 检测详情表（缺陷类型/置信度/耗时）
- 清空 → 二次确认 → `DELETE /screenshots` → 跳转 demo
- 进入评审 → `navigate('/detection/judge')`

### 6.4 DetectionJudge.tsx — 专家逐张判定

**状态**：
```ts
screenshots: ScreenshotItem[]
currentIndex: number
judgments: Record<id, "correct" | "incorrect">
```

**布局**：
```
┌─────────────────┬─────────────────┐
│ [大图 60% 宽]    │ № 5/20         │
│  ┌──划痕──┐     │ 检测: 3 处缺陷  │
│  │ □   □ │     │  划痕 0.92      │
│  │   □   │     │  裂纹 0.87      │
│  │       │     │  凹坑 0.65      │
│  └───────┘     │                │
│                 │ [✅ 判定正确]   │
│                 │ [❌ 判定错误]   │
│                 │                │
│                 │ 进度: ████░ 60%│
│                 │ 正确:12 错误:3 │
│                 │ 得分:21.00/35 │
│                 ├────────────────┤
│                 │ #1 ✓  #4 ✗    │
│                 │ #2    #5 [高亮]│
│                 │ #3 ✓  ...     │
└─────────────────┴─────────────────┘
```

- 判定标准：评委查看检测框是否贴合真实缺陷位置、分类是否正确
- ✅/❌ → `PUT /expert-score/{id}` → 自动跳下一张
- 快捷键：`←→` 切图、`Enter/1` 正确、`Backspace/2` 错误
- 导出 JSON 评分报告

### 6.5 DetectionReport.tsx — 评估报告

```
┌──────────────────────────────────────────┐
│ 模型评估报告                  YOLOv8n     │
├─────────┬─────────┬─────────┬───────────┤
│mAP50    │mAP50-95 │Prec     │ Rec       │ ← 4 个指标卡片
│91.2%    │74.5%    │93.0%    │ 89.0%     │
├─────────┴─────────┴─────────┴───────────┤
│ ┌──────────────────┐ ┌────────────────┐ │
│ │ Loss 曲线          │ │ mAP 曲线       │ │ ← recharts
│ │ box_loss train/val │ │ mAP50 + mAP50-95│ │
│ │ cls_loss train/val │ │                │ │
│ │ 收敛: 🟢           │ │ 最优: 91.2%    │ │
│ └──────────────────┘ └────────────────┘ │
├──────────────────────────────────────────┤
│ 混淆矩阵 (5×5)                           │
│ ┌────┬────┬────┬────┬────┐              │ ← CSS Grid 5×5
│ │45  │1   │0   │2   │0   │ 无缺陷        │    色块深浅=数值
│ ├────┼────┼────┼────┼────┤              │
│ │0   │38  │2   │0   │0   │ 划痕          │
│ ├────┼────┼────┼────┼────┤              │
│ │0   │1   │40  │1   │0   │ 裂纹          │
│ ├────┼────┼────┼────┼────┤              │
│ │1   │0   │0   │37  │2   │ 凹坑          │
│ ├────┼────┼────┼────┼────┤              │
│ │0   │0   │1   │1   │36  │ 毛刺          │
│ └────┴────┴────┴────┴────┘              │
└──────────────────────────────────────────┘
```

---

## 七、完整技术链路

```
摄像头(固定机位 640×480) → canvas 截帧(200ms) → POST /api/detection/detect
→ ONNX Runtime(YOLOv8n, 本地) → NMS 后处理
→ 检测框 + 类别 + 置信度 → canvas 叠加标注(红色矩形+标签)
→ 截取时: 带标注帧 + 检测结果 → POST /api/detection/screenshots
→ 后端存文件 + 入库(detection_results)
→ 回看: GET /api/detection/screenshots → 4 列标注缩略图网格
→ 评分: PUT /api/detection/expert-score/{id} → 实时算分(正确×1.75)
→ 报告: GET /api/detection/report → recharts 双线 mAP/Loss + 5×5 混淆矩阵
```

**离线保证**：❌不调云API，✅ONNX本地推理，✅np+opencv预处理，✅浏览器原生摄像头

---

## 八、开发时间线（1 天，~8h）

```
08:00  启动 Colab 训练 YOLOv8n（并行，不占本地时间）
08:30  后端: detection.py(model) + detection_engine.py（ONNX+Mock+NMS）
09:30  后端: report_service.py + detection.py(router，9接口)
10:30  后端: 注册路由 + 接口测试
11:00  前端: DetectionLayout + DetectionDemo（摄像头+检测框+截图）
12:00  午餐
13:00  前端: DetectionGallery + DetectionJudge（评委评分）
14:30  前端: DetectionReport(recharts) + 路由注册
15:30  Colab 完成 → ONNX → cp 到 models_data/ → 关 Mock 实测
16:00  联调: 真实检测 → 全流程 → 20 张截图 + 评分 + 报告
17:00  Bug 修复 + 边界处理 + 快捷键 + NMS 调参
18:00  端到端验收: 模拟完整比赛流程（传送带画面→检测→评审→报告）
```

---

## 九、数据集 & 训练（方向A）

**数据来源**：公开数据集（NEU-DET 钢材表面缺陷 / KolektorSDD 等）+ 自行采集补充

**类别（5 类）**：
| class_id | 标签 | 说明 |
|---------|------|------|
| 0 | 无缺陷 | background/normal |
| 1 | 划痕 | scratch |
| 2 | 裂纹 | crack |
| 3 | 凹坑 | dent |
| 4 | 毛刺 | burr |

**数据量目标**：每类 ≥ 100 张，共 ≥ 500 张（含标注）

**目录结构**：
```
dataset_industry/
├── train/
│   ├── images/       # *.jpg
│   └── labels/       # *.txt (YOLO format: class_id x_center y_center w h)
└── val/
    ├── images/
    └── labels/
```

**训练**：
```bash
cd backend/train
pip install ultralytics onnx onnxruntime
python train_yolo.py --model yolov8n.pt --data dataset.yaml --epochs 60 --imgsz 640
# 导出 ONNX
yolo export model=runs/detect/train/weights/best.pt format=onnx opset=12
cp best.onnx labels.json results.csv confusion_matrix.json ../models_data/
```

**配置**：YOLOv8n（~3.2M 参数）、SGD lr=0.01、mosaic 增强、早停 15 轮、img_size=640

---

## 十、风险与对策

| 风险 | 应对 |
|------|------|
| 数据集不足 | NEU-DET 公开数据集 + 数据增强（mosaic/mixup/hsv） |
| ONNX 导出兼容 | 固定 `opset_version=12`，`simplify=True` |
| NMS 性能 | 检测目标少（<10），NMS 开销 < 5ms |
| 多类别混淆矩阵复杂 | 5×5 网格用深浅色块区分，0 格灰色弱化 |
| 摄像头不可用 | 预录一段传送带视频作降级方案 |
| 传送带联动 | 选拔赛阶段不强求物理联动，摄像头固定机位模拟即可 |

---

## 十一、与 demo02（方向C）的差异

| 维度 | 方向 A（本项目） | 方向 C（demo02） |
|------|----------------|-----------------|
| 任务类型 | 目标检测 | 图像分类 |
| 模型 | YOLOv8n | MobileNetV3-Small |
| 类别数 | 5 类（多标签） | 2 类（正常/可疑） |
| 输出 | 检测框+类别+置信度 | 类别+置信度 |
| 预处理 | 640×640 letterbox | 224×224 center_crop |
| 后处理 | NMS + 框解码 | Softmax |
| 混淆矩阵 | 5×5 | 2×2 |
| 评估指标 | mAP50, mAP50-95 | Accuracy, Loss |
| 前端标注 | 红框 + 标签叠加 | 顶部半透明条 |
| 端口 | 2360（建议） | 2350（demo02 占用） |
| 数据集 | NEU-DET 钢材缺陷 | 反诈界面截图 |

---

## 十二、项目初始化命令

```bash
# 1. 创建项目目录
mkdir industry_defect_detector && cd industry_defect_detector

# 2. 后端
mkdir -p backend/{models,services,routers,models_data,uploads/detection_screenshots,train}
cd backend
python -m venv venv && source venv/bin/activate  # Windows: venv\Scripts\activate
pip install fastapi uvicorn sqlalchemy onnxruntime opencv-python-headless pillow python-multipart
# 配置 config.py → PORT=2360

# 3. 前端
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install @mui/material @emotion/react @emotion/styled recharts react-router-dom axios
# vite.config.ts → proxy /api → http://127.0.0.1:2360

# 4. 启动
# 终端1: cd backend && uvicorn main:app --port 2360 --reload
# 终端2: cd frontend && npm run dev -- --port 2400
```
