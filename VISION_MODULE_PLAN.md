# AI 视觉竞赛模块 — 开发规格书

> **赛题**：2026 睿抗 CAIR — AI 视觉应用赛（选拔赛）
> **作品**：基于 AI 视觉的反诈界面真伪鉴别系统（方向 C，形态 C）
> **项目**：demo02（智盾反诈平台），仅方向 C
> **约束**：独立模块不碰现有功能、离线 ONNX、1 天工期

---

## 〇、赛题对标

| 赛题要求 | 实现 | 达标 |
|---------|------|:--:|
| 深度学习 CNN | MobileNetV3-Small 二分类 | ✅ |
| 离线禁云 API | ONNX Runtime 本地推理 | ✅ |
| ① 评估报告(Acc/Loss曲线) | VisionReport 页，results.csv 驱动 | ✅ |
| ② 摄像头推理+自动截取20张 | VisionDemo 页 | ✅ |
| ③ 界面展示20张+逐张判定+自动算分 | VisionHistory + VisionExpert | ✅ |
| A档：缩略图回看 | VisionHistory 4列网格 | ✅ |
| A档：专家评审+自动统计 | VisionExpert 正确数×1.75 | ✅ |
| 180s 时限 | VisionDemo 倒计时面板 | ✅ |
| 完整 GUI | 4 个 React 页面 + MUI + Tailwind | ✅ |
| 作品唯一性 | demo02 唯一参赛作品 | ✅ |

**评分目标**：样本准确度 28+/35、时效性 15/15、报告 A档、交互 A档、答辩 20+/25

---

## 一、文件清单

```
backend/                              reactProject/src/app/
├── models/vision.py       [新建]     ├── pages/vision/           [新建]
├── services/                         │   ├── VisionLayout.tsx   [新建]
│   ├── __init__.py        [新建]     │   ├── VisionDemo.tsx     [新建]
│   ├── vision_engine.py   [新建]     │   ├── VisionHistory.tsx  [新建]
│   └── vision_report.py   [新建]     │   ├── VisionExpert.tsx   [新建]
├── routers/vision.py      [新建]     │   └── VisionReport.tsx   [新建]
├── vision_models/         [新建]     └── routes.tsx              [修改]
│   ├── model.onnx         [训练产出]
│   ├── labels.json        [训练产出]
│   ├── results.csv        [训练产出]
│   └── confusion_matrix.json [训练产出]
└── train/train_model.py   [已存在]
```

**需修改的现有文件（仅 3 处）**：
- `backend/models/__init__.py`：+1 行 import + 1 行 `__all__` 追加 `VisionResult`
- `backend/main.py`：+1 行 `from routers.vision import router as vision_router` + 1 行 `app.include_router(vision_router)`
- `reactProject/src/app/routes.tsx`：+5 个 lazy import + 1 个 `/vision/*` 路由组

---

## 二、数据库模型 — models/vision.py

沿用项目模式：`String(32)` PK（`gen_id()`），`String(20)` 时间，`Integer` 布尔。

```python
from sqlalchemy import Column, String, Integer, Float
from database import Base

class VisionResult(Base):
    __tablename__ = "vision_results"
    id = Column(String(32), primary_key=True)          # uuid4 hex[:12]
    filename = Column(String(200), default="")
    filepath = Column(String(500), default="")          # uploads/vision_screenshots/xxx.jpg
    predicted_class = Column(Integer, default=0)        # 0=正常 1=可疑
    predicted_label = Column(String(100), default="")
    confidence = Column(Float, default=0.0)
    inference_time_ms = Column(Float, default=0.0)
    expert_judgment = Column(String(20), default="")    # "" / "correct" / "incorrect"
    created_at = Column(String(20), default="")
```

---

## 三、ONNX 推理引擎 — services/vision_engine.py

**核心设计**：单例模式（`get_vision_engine()`）+ Mock 降级（无模型时返回随机结果）

**预处理链路**（严格 ImageNet 标准）：
```
bytes → cv2.imdecode(BGR) → cvtColor(BGR→RGB) → resize(224,224)
→ /255.0 → (img-[.485,.456,.406])/[.229,.224,.225]
→ transpose(2,0,1) → expand_dims(0) → (1,3,224,224) float32
```

**VisionEngine 类骨架**：
```python
class VisionEngine:
    def __init__(self):
        self.mock = not os.path.exists(os.path.join(VISION_MODEL_DIR, "model.onnx"))
        self.session = None if self.mock else ort.InferenceSession(...)
        self.labels = json.load(open(labels_path))["labels"]  # 默认 ["正常界面","可疑界面"]

    def infer(self, image_bytes: bytes) -> dict:
        t0 = time.time()
        if self.mock:
            class_id, conf, elapsed = random.randint(0,1), random.uniform(0.7,0.99), random.uniform(5,25)
        else:
            outputs = self.session.run(["output"], {"input": preprocess(image_bytes)})
            class_id = np.argmax(outputs[0]).item()
            conf = softmax(outputs[0])[class_id].item()
            elapsed = (time.time() - t0) * 1000
        return {"predicted_class": class_id, "predicted_label": self.labels[class_id],
                "confidence": round(conf, 4), "inference_time_ms": round(elapsed, 1)}
```

---

## 四、评估报告服务 — services/vision_report.py

读取 `results.csv`（`epoch,train_loss,val_loss,train_acc,val_acc`）和 `confusion_matrix.json`，返回：
```python
{
  "metrics": {"accuracy": 0.935, "precision": 0.92, "recall": 0.94, "f1": 0.93, "epochs": 45},
  "loss_curve": [{"epoch": 1, "train_loss": 0.693, "val_loss": 0.682}, ...],
  "acc_curve":  [{"epoch": 1, "train_acc": 0.55, "val_acc": 0.58}, ...],
  "confusion_matrix": [[48,2],[3,47]]  # [[TN,FP],[FN,TP]]
}
```

---

## 五、API 路由 — routers/vision.py

- 前缀 `/api/vision`，**不加 JWT 认证**（比赛现场直接操作设备）
- 统一响应 `response_model=ApiResponse`
- Pydantic Schema 在路由文件内部定义

| # | 方法 | 路径 | 功能 | 请求 | 响应 data 关键字段 |
|---|------|------|------|------|------------------|
| 1 | GET | `/model-info` | 模型元信息 | - | `{model_name, labels[], num_classes, input_size, framework}` |
| 2 | POST | `/infer` | 单帧推理 | FormData:`file` | `{id, predicted_label, confidence, inference_time_ms}` |
| 3 | POST | `/screenshots` | 保存截图 | FormData:`file+predicted_class+label+confidence+time_ms` | `{id, filename}` |
| 4 | GET | `/screenshots` | 截图列表 | - | `{items[], total, model_label}` |
| 5 | GET | `/screenshots/{id}` | 单张详情 | path id | 完整字段 |
| 6 | DELETE | `/screenshots` | 清空全部 | - | `{deleted_count}` |
| 7 | PUT | `/expert-score/{id}` | 更新判定 | `{judgment:"correct"\|"incorrect"}` | 更新后 item |
| 8 | GET | `/expert-summary` | 评分汇总 | - | `{total, judged, correct, incorrect, score, max_score:35.0, details[]}` |
| 9 | GET | `/report` | 评估报告 | - | `{metrics, loss_curve[], acc_curve[], confusion_matrix}` |

**关键计算**：接口 8 `score = correct × 1.75`，满分 35.00

---

## 六、前端页面详设

### 6.1 路由注册（routes.tsx 新增）
```tsx
{
  path: 'vision',
  element: <LazyPage><VisionLayout /></LazyPage>,
  children: [
    { index: true, element: <Navigate to="demo" replace /> },
    { path: 'demo',    element: <LazyPage><VisionDemo /></LazyPage> },
    { path: 'history', element: <LazyPage><VisionHistory /></LazyPage> },
    { path: 'expert',  element: <LazyPage><VisionExpert /></LazyPage> },
    { path: 'report',  element: <LazyPage><VisionReport /></LazyPage> },
  ],
}
```

### 6.2 VisionLayout.tsx — 布局壳

```
┌───────────────────────────────────────────┐
│ AI 视觉竞赛模块                 [模式指示] │ ← AppBar
├────────┬──────────────────────────────────┤
│ 📷 实时 │ <Outlet />                      │ ← Drawer(220px深色) + 主体
│ 📊 截图 │                                 │
│ 🧑‍⚖️ 专家 │                                 │
│ 📈 报告 │                                 │
├────────┴──────────────────────────────────┤
│ 模型: fraud | 截图: 15/20 | ONNX模式       │ ← 底部状态栏
└───────────────────────────────────────────┘
```

- `MUI Drawer`（variant="permanent"，220px）+ `NavLink` 高亮当前路由
- 全局 **VisionContext** 提供 `modelInfo` + `screenshotCount`
- onMount 调 `GET /model-info`，30s 轮询 `GET /screenshots` 更新计数
- 底部栏：模型名 + 截图计数 + 模式指示（绿灯 ONNX / 黄灯 Mock）

### 6.3 VisionDemo.tsx — 实时推理+截图（赛题动作②）

**状态**：
```ts
stream: MediaStream | null; lastResult: InferResult | null
screenshots: ScreenshotItem[]; autoCapture: boolean
captureCount: number; countdown: number(初始180s)
isCapturing: boolean; cameraError: string|null; fps: number
```

**布局**：
```
┌────────────────────┬──────────────┐
│ [video摄像头实时]    │ 类别: 可疑界面 │
│ [canvas标注叠加]     │ 置信度: 94.2%│
│                    │ 耗时: 14.5ms │
│ ⚠ 可疑界面 94.2%   │ [手动截取]   │
├────────────────────┤ [自动采集 🟢]│
│ □ □ □ □ □ ...缩略条 │ N/20  180s  │
│                    │ [完成采集]   │
└────────────────────┴──────────────┘
```

**6 个核心行为**：
1. **摄像头初始化**：`getUserMedia({video:{width:640,height:480}})`，权限拒绝→错误提示+重试
2. **实时推理循环**：`setInterval(200ms)` → canvas截帧→`POST /infer`→canvas标注→更新fps
3. **Canvas标注**：顶部半透明条（红=可疑/绿=正常）+ 标签+置信度
4. **手动截取**：按钮→`canvas.toBlob`→`POST /infer`+`POST /screenshots`→Toast→缩略条追加
5. **自动采集**：开关开后每2s自动截，满20或超时自动停
6. **完成采集**：按钮→MUI Dialog确认→`navigate('/vision/history')`

**边界**：权限拒绝→错误+重试；推理超时(>500ms)→跳过；满20→禁用按钮；倒计时归零→黄框警告；卸载时清理intervals+停止摄像头流

### 6.4 VisionHistory.tsx — 截图回看

```
┌──────────────────────────────────────┐
│ 截图回看 (20/20)  [清空重采][进入评分]│
├──────────────────────────────────────┤
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐│
│ │⚠可疑 │ │✓正常 │ │⚠可疑 │ │✓正常 ││ 4列Grid
│ │94.2% │ │88.1% │ │76.5% │ │91.3% ││ 160×120px
│ └──────┘ └──────┘ └──────┘ └──────┘│ 右下浮层标签
│ ...5行×4列=20张                       │
└──────────────────────────────────────┘
```

- onMount `GET /screenshots`，缩略图右下角半透明浮层标签
- 点击→MUI Dialog：大图+信息表（类别/置信度/耗时/时间）
- 清空→二次确认→`DELETE /screenshots`→跳转demo
- 进入评分→`navigate('/vision/expert')`

### 6.5 VisionExpert.tsx — 专家逐张判定（赛题动作③）

**状态**：`screenshots[], currentIndex, judgments: Record<id, "correct"|"incorrect">`

**布局**：
```
┌─────────────────┬─────────────────┐
│ [大图 60%宽]     │ № 5/20         │
│                 │ 预测: ⚠ 可疑    │
│                 │ 置信: 94.2%    │
│                 │ [✅ 判定正确]   │ ← 绿色大按钮
│                 │ [❌ 判定错误]   │ ← 红色大按钮
│                 │ 进度: ████░ 60%│
│                 │ 正确:12 错误:3  │
│                 │ 得分:21.00/35  │ ← 实时算分
│                 ├─────────────────┤
│                 │ #1 ✓  #4 ✗     │ ← 缩略条竖向
│                 │ #2    #5 [高亮] │   overflow-y:auto
│                 │ #3 ✓  ...      │   已判:绿✓/红✗
└─────────────────┴─────────────────┘
```

**行为**：
- onMount `GET /screenshots`，判定后立即 `PUT /expert-score/{id}` 持久化
- ✅/❌→更新状态+自动跳下一张，右侧面板实时更新（进度条+计数+得分）
- 得分公式：`correctCount × 1.75`，满分 35.00
- 缩略条点击快速跳转，已判定绿框(✓)/红框(✗)，当前蓝框高亮
- 快捷键：`←→`切图、`Enter/1`正确、`Backspace/2`错误
- 导出：`GET /expert-summary`→`JSON.stringify`→下载

**导出格式**（赛题要求）：
```json
{"model":"fraud_classifier","total":20,"judged":20,"correct":18,"incorrect":2,
 "score":31.50,"max_score":35.00,"details":[{"id":"a1","predicted_label":"可疑界面","confidence":0.942,"judgment":"correct"},...]}
```

### 6.6 VisionReport.tsx — 评估报告（赛题动作①）

```
┌──────────────────────────────────────────┐
│ 模型评估报告              MobileNetV3-Small│
├────────┬────────┬────────┬───────────────┤
│Acc 93.5%│Prec 92%│Rec 94%│ F1 0.930     │ ← 4 个指标卡片
├────────┴────────┴────────┴───────────────┤
│ ┌───────────────┐ ┌───────────────┐      │
│ │ Loss 曲线      │ │ Accuracy 曲线 │      │ ← recharts LineChart
│ │ train蓝/val红  │ │ train蓝/val红 │      │   双线(X=Epoch)
│ │ 收敛: 🟢已收敛 │ │ 最优: 93.5%   │      │   Tooltip+Legend
│ └───────────────┘ └───────────────┘      │
├──────────────────────────────────────────┤
│ 混淆矩阵          正常预测   可疑预测      │ ← CSS Grid 4格
│ ┌────────┬────────┐                      │   色块深浅=数值
│ │TN:48   │FP:2    │  正常真实             │
│ │(深绿)  │(浅红)  │                      │
│ ├────────┼────────┤                      │
│ │FN:3    │TP:47   │  可疑真实             │
│ │(浅红)  │(深绿)  │                      │
│ └────────┴────────┘                      │
└──────────────────────────────────────────┘
```

- onMount `GET /report`
- 指标卡片：MUI Card + Typography，4列Grid
- 曲线：`recharts <LineChart>`，双Line（train蓝/val红）
- 收敛判定：最后5个val_loss波动<0.01→🟢已收敛；否则🟡未完全收敛
- 混淆矩阵：4个Box CSS Grid，`backgroundColor`随数值深浅变化

---

## 七、完整技术链路

```
摄像头(video) → requestAnimationFrame(200ms) → canvas.toBlob(JPEG,0.85)
→ fetch POST /api/vision/infer → ONNX Runtime(本地) → label+confidence+ms
→ canvas 叠加标注 → 截取时: canvas帧+结果 → POST /api/vision/screenshots
→ 后端存文件(uploads/vision_screenshots/) + 入库(vision_results)
→ 回看: GET /api/vision/screenshots → 4列缩略图
→ 评分: PUT /api/vision/expert-score/{id} → 实时算分(正确×1.75)
→ 报告: GET /api/vision/report → recharts双折线+混淆矩阵
```

离线保证：❌不调云API，✅ONNX本地推理，✅numpy+opencv预处理，✅浏览器原生摄像头

---

## 八、开发时间线（1 天，~8h）

```
08:00  启动 Colab 训练（与开发并行，不占本地时间）
08:30  后端: vision.py(model) + vision_engine.py（ONNX+Mock）
09:30  后端: vision_report.py + vision.py(router，9接口)
10:30  后端: 注册路由 + Postman 逐个测接口
11:00  前端: VisionLayout + VisionDemo（摄像头+推理+截图）
12:00  午餐
13:00  前端: VisionHistory + VisionExpert（评委评分）
14:30  前端: VisionReport(recharts) + routes.tsx 注册
15:30  Colab完成 → ONNX → cp到vision_models/ → 关Mock
16:00  联调: 真实推理 → 全流程 → 20张截图+评分+报告
17:00  Bug修复 + 边界处理 + 快捷键
18:00  端到端验收: 模拟完整比赛流程
```

---

## 九、数据集 & 训练（方向 C）

**采集**：正常界面（工行/建行/招行/支付宝截图）≥40张 + 可疑界面（钓鱼网站截图）≥40张

**目录**：`dataset_fraud/train/{real,fake}/` + `val/{real,fake}/`，80/20 划分

**训练**：
```bash
cd backend/train
pip install torch torchvision timm onnx scikit-learn
python train_model.py --direction fraud --data_dir ./dataset_fraud --output_dir ./output_fraud
cp output_fraud/model.onnx labels.json results.csv confusion_matrix.json ../vision_models/
```

**配置**：MobileNetV3-Small（pretrained, num_classes=2）、AdamW lr=1e-4、增强（Flip+ColorJitter+Rotation+Affine）、50epoch早停8轮

---

## 十、风险与对策

| 风险 | 应对 |
|------|------|
| 数据集不足 | 数据增强开到最大 + 降低早停阈值 |
| ONNX 兼容问题 | 固定 `opset_version=12` |
| 摄像头不可用 | 笔记本自带摄像头兜底 |
| 推理慢 | MobileNetV3-Small ~15ms |
| Loss 不收敛 | 降lr到5e-5、加增强、检查标签 |
| Mock切真实崩溃 | 共用输出结构，只需放文件 |
