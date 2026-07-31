"""视觉竞赛 — ONNX 推理引擎（多模型 + 多任务支持 + Mock 降级）

模型目录结构:
  vision_models/
    model.onnx           ← 默认模型（兼容旧版）
    labels.json          ← 默认标签
    my_model/            ← 新模型子目录
      model.onnx
      labels.json        ← 可标注 task: "classification" | "detection"

支持的模型类型:
  - classification: 分类模型 (如 MobileNetV3)，输出 [1, num_classes] logits
  - detection:      YOLO 系列目标检测 (如 YOLO11n)，输出 [1, 4+nc, anchors]
                    坐标为中心格式 (cx, cy, w, h)，置信度已 sigmoid
"""
import os
import json
import time
import random
import logging
import numpy as np
from typing import Optional

logger = logging.getLogger("vision_engine")

# 模型文件目录
_VISION_MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "vision_models")

# ImageNet 均值/标准差 (分类模型预处理用)
_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

# 引擎缓存: {model_name: VisionEngine}
_engines: dict = {}
_DEFAULT_NAME = "default"

# YOLO 检测解码参数
_DET_CONF_THRESH = 0.25
_DET_IOU_THRESH = 0.45


def _get_model_paths(model_name: Optional[str] = None) -> tuple:
    """根据模型名获取 onnx 和 labels 路径"""
    if model_name and model_name != _DEFAULT_NAME:
        # 子目录模型: vision_models/{name}/model.onnx
        model_dir = os.path.join(_VISION_MODEL_DIR, model_name)
        return (
            os.path.join(model_dir, "model.onnx"),
            os.path.join(model_dir, "labels.json"),
        )
    else:
        # 默认模型: vision_models/model.onnx
        return (
            os.path.join(_VISION_MODEL_DIR, "model.onnx"),
            os.path.join(_VISION_MODEL_DIR, "labels.json"),
        )


def _load_labels_raw(labels_path: str):
    """加载 labels.json 原始内容（dict 或 list），失败返回 {}"""
    if not os.path.exists(labels_path):
        return {}
    try:
        with open(labels_path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _load_labels(labels_path: str) -> list[str]:
    """从 labels.json 提取标签列表，失败返回空列表"""
    data = _load_labels_raw(labels_path)
    if isinstance(data, dict) and "labels" in data:
        return data["labels"]
    if isinstance(data, list):
        return data
    return []


def list_onnx_models() -> list[dict]:
    """扫描 vision_models/ 列出所有可用 ONNX 模型"""
    models = []
    # 默认模型
    default_onnx = os.path.join(_VISION_MODEL_DIR, "model.onnx")
    if os.path.exists(default_onnx):
        labels = _load_labels(os.path.join(_VISION_MODEL_DIR, "labels.json"))
        raw = _load_labels_raw(os.path.join(_VISION_MODEL_DIR, "labels.json"))
        models.append({
            "name": "default",
            "label": "默认模型 (人脸安全检测)",
            "onnx_path": default_onnx,
            "labels": labels,
            "num_labels": len(labels),
            "task": raw.get("task", "classification") if isinstance(raw, dict) else "classification",
        })
    # 子目录模型
    if os.path.isdir(_VISION_MODEL_DIR):
        for entry in os.listdir(_VISION_MODEL_DIR):
            sub_dir = os.path.join(_VISION_MODEL_DIR, entry)
            if not os.path.isdir(sub_dir):
                continue
            onnx_path = os.path.join(sub_dir, "model.onnx")
            if os.path.exists(onnx_path):
                labels = _load_labels(os.path.join(sub_dir, "labels.json"))
                raw = _load_labels_raw(os.path.join(sub_dir, "labels.json"))
                task = raw.get("task", "classification") if isinstance(raw, dict) else "classification"
                models.append({
                    "name": entry,
                    "label": f"自定义模型 ({entry})",
                    "onnx_path": onnx_path,
                    "labels": labels,
                    "num_labels": len(labels),
                    "task": task,
                })
    return models


def get_vision_engine(model_name: Optional[str] = None) -> "VisionEngine":
    """获取推理引擎（按需缓存）。model_name=None 使用默认模型"""
    name = model_name or _DEFAULT_NAME
    if name not in _engines:
        _engines[name] = VisionEngine(name)
    return _engines[name]


class VisionEngine:
    """ONNX 推理引擎（支持分类与检测两类任务）"""

    def __init__(self, model_name: str = _DEFAULT_NAME):
        self.model_name = model_name
        onnx_path, labels_path = _get_model_paths(
            model_name if model_name != _DEFAULT_NAME else None
        )
        self.onnx_path = onnx_path
        self.mock = not os.path.exists(onnx_path)
        self.session = None

        raw = _load_labels_raw(labels_path)
        # 标签列表
        if isinstance(raw, dict) and "labels" in raw:
            self.labels = raw["labels"] or ["class_0", "class_1", "class_2"]
        elif isinstance(raw, list):
            self.labels = raw
        else:
            self.labels = ["class_0", "class_1", "class_2"]

        # 任务类型 + 输入尺寸
        self.task = "classification"
        self.input_size = 224
        if isinstance(raw, dict):
            if raw.get("task") == "detection":
                self.task = "detection"
            isz = raw.get("input_size")
            if isinstance(isz, list) and len(isz) >= 2:
                self.input_size = int(isz[-1])  # 取最后维度 (H 或 W)

        # 加载 ONNX 会话（自动选择 GPU / CPU）
        if not self.mock:
            try:
                import onnxruntime as ort
                providers = self._select_providers()
                self.session = ort.InferenceSession(onnx_path, providers=providers)
                self.provider_name = self.session.get_providers()[0] if self.session.get_providers() else "unknown"
                # 从模型输入/输出推断任务类型与输入尺寸（覆盖 labels.json 推断）
                self._infer_spec_from_model()
                logger.info(
                    f"ONNX 模型 [{model_name}] 已加载: {onnx_path} "
                    f"(task={self.task}, input={self.input_size}, provider={self.provider_name})"
                )
            except Exception as e:
                logger.error(f"加载 ONNX 模型 [{model_name}] 失败: {e}，降级到 Mock 模式")
                self.mock = True
        else:
            logger.warning(f"模型 [{model_name}] 文件不存在 ({onnx_path})，启用 Mock 模式")

    def _infer_spec_from_model(self):
        """依据 ONNX 模型的输入/输出形状自动推断任务类型与输入尺寸"""
        try:
            in_shape = self.session.get_inputs()[0].shape
            # 输入: [1, 3, H, W]
            if len(in_shape) == 4 and all(isinstance(d, int) for d in in_shape[2:]):
                self.input_size = in_shape[2]
            # 输出推断任务
            out = self.session.get_outputs()[0].shape
            if len(out) == 3 and all(isinstance(d, int) for d in out):
                a, b, c = out  # [C, N] 或 [N, C]
                nc = len(self.labels)
                # 检测模型特征维度 = 4 + nc (如 YOLO: 4坐标 + 置信度/类别)
                det_feat = 4 + max(nc, 1)
                if (a == det_feat or b == det_feat) and max(a, b, c) > 100:
                    self.task = "detection"
        except Exception:
            pass

    # ───────────────────────── 推理入口 ─────────────────────────

    def infer(self, image_bytes: bytes) -> dict:
        """推理入口，自动按任务类型分发"""
        t0 = time.time()
        if self.mock:
            return self._mock_infer()

        if self.task == "detection":
            return self._infer_detection(image_bytes, t0)
        return self._infer_classification(image_bytes, t0)

    # ───────────────────────── 分类任务 ─────────────────────────

    def _infer_classification(self, image_bytes: bytes, t0: float) -> dict:
        import cv2
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)  # BGR
        if img is None:
            raise ValueError("无法解码图片")
        img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        img = cv2.resize(img, (self.input_size, self.input_size))
        img = img.astype(np.float32) / 255.0
        img = (img - _MEAN) / _STD
        img = img.transpose(2, 0, 1)                  # HWC → CHW
        img = np.expand_dims(img, axis=0)              # (1, 3, H, W)

        outputs = self.session.run(None, {self.session.get_inputs()[0].name: img})
        logits = outputs[0][0]                          # [num_classes]
        exp_vals = np.exp(logits - np.max(logits))
        probs = exp_vals / np.sum(exp_vals)
        class_id = int(np.argmax(probs))
        confidence = round(float(probs[class_id]), 4)
        elapsed = round((time.time() - t0) * 1000, 1)

        return {
            "predicted_class": class_id,
            "predicted_label": self.labels[class_id] if class_id < len(self.labels) else "unknown",
            "confidence": confidence,
            "inference_time_ms": elapsed,
            "task": "classification",
        }

    # ───────────────────────── 检测任务 (YOLO) ─────────────────────────

    def _infer_detection(self, image_bytes: bytes, t0: float) -> dict:
        import cv2
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)  # BGR
        if img is None:
            raise ValueError("无法解码图片")
        h0, w0 = img.shape[:2]
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        resized = cv2.resize(rgb, (self.input_size, self.input_size))
        blob = resized.astype(np.float32) / 255.0      # 检测模型: 仅 /255，无均值减法
        blob = blob.transpose(2, 0, 1)[None, ...]       # (1, 3, IN, IN)

        outputs = self.session.run(None, {self.session.get_inputs()[0].name: blob})
        boxes = self._decode_detection(outputs, w0, h0)

        max_conf = max((b["confidence"] for b in boxes), default=0.0)
        elapsed = round((time.time() - t0) * 1000, 1)

        return {
            "boxes": boxes,
            "face_count": len(boxes),
            "confidence": round(float(max_conf), 4),
            "inference_time_ms": elapsed,
            "task": "detection",
        }

    def _decode_detection(self, outputs, orig_w: int, orig_h: int) -> list:
        """解码 YOLO 输出 [1, 4+nc, anchors] → 原始坐标框列表"""
        pred = outputs[0][0]                            # [C, N]
        C, N = pred.shape
        nc = C - 4
        if nc < 1:
            return []
        pred = pred.T                                   # [N, C]

        if nc == 1:
            conf = pred[:, 4]
            # 若未经过 sigmoid 激活（范围超出 [0,1]），则补一次
            if conf.max() > 1.0 or conf.min() < 0.0:
                conf = 1.0 / (1.0 + np.exp(-conf))
            class_ids = np.zeros(N, dtype=int)
        else:
            cls = pred[:, 4:4 + nc]
            if cls.max() > 1.0 or cls.min() < 0.0:
                cls = 1.0 / (1.0 + np.exp(-cls))
            class_ids = np.argmax(cls, axis=1)
            conf = cls[np.arange(N), class_ids]

        cx, cy, w, h = pred[:, 0], pred[:, 1], pred[:, 2], pred[:, 3]
        x1 = cx - w / 2
        y1 = cy - h / 2
        x2 = cx + w / 2
        y2 = cy + h / 2

        mask = conf > _DET_CONF_THRESH
        if not np.any(mask):
            return []
        x1, y1, x2, y2 = x1[mask], y1[mask], x2[mask], y2[mask]
        conf, class_ids = conf[mask], class_ids[mask]

        # 缩放回原始图像坐标（resize 为拉伸，线性缩放）
        sx = orig_w / self.input_size
        sy = orig_h / self.input_size
        x1, x2 = x1 * sx, x2 * sx
        y1, y2 = y1 * sy, y2 * sy

        boxes = []
        for cid in np.unique(class_ids):
            cm = class_ids == cid
            boxes.extend(self._nms(
                x1[cm], y1[cm], x2[cm], y2[cm], conf[cm], _DET_IOU_THRESH, int(cid)
            ))
        return boxes

    @staticmethod
    def _select_providers() -> list:
        """优先 GPU (CUDA)，不可用时回退 CPU。"""
        import onnxruntime as ort
        available = ort.get_available_providers()
        providers = []
        if "CUDAExecutionProvider" in available:
            providers.append("CUDAExecutionProvider")
        providers.append("CPUExecutionProvider")
        return providers

    def _nms(self, x1, y1, x2, y2, scores, iou_thresh, cid) -> list:
        """逐类别非极大值抑制"""
        idx = np.argsort(scores)[::-1]
        keep = []
        while len(idx) > 0:
            i = idx[0]
            keep.append(int(i))
            if len(idx) == 1:
                break
            xx1 = np.maximum(x1[i], x1[idx[1:]])
            yy1 = np.maximum(y1[i], y1[idx[1:]])
            xx2 = np.minimum(x2[i], x2[idx[1:]])
            yy2 = np.minimum(y2[i], y2[idx[1:]])
            w = np.maximum(0.0, xx2 - xx1)
            h = np.maximum(0.0, yy2 - yy1)
            inter = w * h
            area_i = (x2[i] - x1[i]) * (y2[i] - y1[i])
            area_j = (x2[idx[1:]] - x1[idx[1:]]) * (y2[idx[1:]] - y1[idx[1:]])
            iou = inter / (area_i + area_j - inter + 1e-6)
            idx = idx[1:][iou <= iou_thresh]

        out = []
        for i in keep:
            label = self.labels[cid] if cid < len(self.labels) else f"class_{cid}"
            out.append({
                "bbox": [int(round(float(x1[i]))), int(round(float(y1[i]))),
                         int(round(float(x2[i]))), int(round(float(y2[i])))],
                "confidence": round(float(scores[i]), 4),
                "label": label,
            })
        return out

    # ───────────────────────── Mock 模式 ─────────────────────────

    def _mock_infer(self) -> dict:
        if self.task == "detection":
            num = random.randint(0, 2)
            boxes = []
            for _ in range(num):
                x1 = random.randint(20, 200)
                y1 = random.randint(20, 200)
                boxes.append({
                    "bbox": [x1, y1, x1 + random.randint(40, 120), y1 + random.randint(40, 120)],
                    "confidence": round(random.uniform(0.7, 0.98), 4),
                    "label": self.labels[0] if self.labels else "face",
                })
            return {
                "boxes": boxes,
                "face_count": len(boxes),
                "confidence": round(random.uniform(0.7, 0.98), 4),
                "inference_time_ms": round(random.uniform(5, 25), 1),
                "task": "detection",
            }
        num_classes = max(len(self.labels), 1)
        class_id = random.randint(0, num_classes - 1)
        return {
            "predicted_class": class_id,
            "predicted_label": self.labels[class_id] if class_id < len(self.labels) else "unknown",
            "confidence": round(random.uniform(0.70, 0.99), 4),
            "inference_time_ms": round(random.uniform(5, 25), 1),
            "task": "classification",
        }
