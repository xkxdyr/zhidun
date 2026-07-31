"""人脸安全检测引擎 — ResNet-10 SSD 检测 + LBPH 人脸识别验证"""
import os
import time
import logging
import numpy as np

logger = logging.getLogger("face_engine")

# ── 路径配置 ──
_MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "vision_models")
_REGISTER_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads", "face_register")
os.makedirs(_REGISTER_DIR, exist_ok=True)

_PROTOTXT_PATH = os.path.join(_MODEL_DIR, "deploy.prototxt")
_CAFFEMODEL_PATH = os.path.join(_MODEL_DIR, "res10_300x300_ssd_iter_140000.caffemodel")

_engine = None


def get_face_engine():
    global _engine
    if _engine is None:
        _engine = FaceEngine()
    return _engine


def _user_face_path(user_id: str) -> str:
    return os.path.join(_REGISTER_DIR, f"user_face_{user_id}.jpg")

def _user_model_path(user_id: str) -> str:
    return os.path.join(_REGISTER_DIR, f"face_recognizer_{user_id}.yml")


class FaceEngine:
    """AI 视觉模型: ResNet-10 SSD 检测 (DNN) + LBPH 人脸识别 (OpenCV)"""

    def __init__(self):
        import cv2
        self.cv2 = cv2
        self.model_loaded = False
        self.model_name = "ResNet-10 SSD"
        self.framework = "OpenCV DNN (Deep Neural Network)"

        # ── 加载 ResNet-10 SSD 检测模型 ──
        if os.path.exists(_PROTOTXT_PATH) and os.path.exists(_CAFFEMODEL_PATH):
            try:
                self.net = cv2.dnn.readNetFromCaffe(_PROTOTXT_PATH, _CAFFEMODEL_PATH)
                self.model_loaded = True
                logger.info(f"AI 检测模型已加载: {self.model_name}")
            except Exception as e:
                logger.warning(f"模型加载失败: {e}")
                self._init_fallback(cv2)
        else:
            logger.warning("模型文件缺失，降级 Haar Cascade")
            self._init_fallback(cv2)

        # ── 按用户隔离的识别器 ──
        # user_recognizers: {user_id: cv2.face.LBPHFaceRecognizer}
        # user_face_refs:    {user_id: np.ndarray}
        self._user_recognizers: dict = {}
        self._user_face_refs: dict = {}

        # 预加载已有用户模型
        self._load_all_user_models()

        # 兼容旧的全局文件（迁移到 default 用户）
        self._migrate_old_files()

        logger.info(
            f"FaceEngine 就绪: deep_model={self.model_loaded}, "
            f"registered_users={list(self._user_face_refs.keys())}"
        )

    def _init_fallback(self, cv2):
        cascade_path = cv2.data.haarcascades + 'haarcascade_frontalface_default.xml'
        self.face_cascade = cv2.CascadeClassifier(cascade_path)
        self.model_loaded = False
        self.model_name = "Haar Cascade (fallback)"
        self.framework = "Traditional CV"

    # ═══════════════════════════════════════════════════════════════
    # 用户模型加载
    # ═══════════════════════════════════════════════════════════════

    def _load_all_user_models(self):
        """扫描注册目录，加载所有已注册用户"""
        for fname in os.listdir(_REGISTER_DIR):
            if fname.startswith("user_face_") and fname.endswith(".jpg"):
                user_id = fname[len("user_face_"):-len(".jpg")]
                face_path = _user_face_path(user_id)
                model_path = _user_model_path(user_id)
                face_ref = self.cv2.imread(face_path, self.cv2.IMREAD_COLOR)
                if face_ref is not None:
                    self._user_face_refs[user_id] = face_ref
                    if os.path.exists(model_path):
                        try:
                            r = self.cv2.face.LBPHFaceRecognizer_create()
                            r.read(model_path)
                            r.setThreshold(120.0)
                            self._user_recognizers[user_id] = r
                            logger.info(f"用户 '{user_id}' LBPH 模型已加载")
                        except Exception as e:
                            logger.warning(f"用户 '{user_id}' 模型加载失败: {e}")

    def _migrate_old_files(self):
        """迁移旧版全局文件到 default 用户"""
        old_face = os.path.join(_REGISTER_DIR, "user_face.jpg")
        old_model = os.path.join(_REGISTER_DIR, "face_recognizer.yml")
        new_face = _user_face_path("default")
        new_model = _user_model_path("default")
        if os.path.exists(old_face) and not os.path.exists(new_face):
            try:
                import shutil
                shutil.copy2(old_face, new_face)
                if os.path.exists(old_model) and not os.path.exists(new_model):
                    shutil.copy2(old_model, new_model)
                os.remove(old_face)
                if os.path.exists(old_model):
                    os.remove(old_model)
                logger.info("旧全局文件已迁移到 'default' 用户")
            except Exception as e:
                logger.warning(f"迁移旧文件失败: {e}")

    def _get_recognizer(self, user_id: str):
        return self._user_recognizers.get(user_id)

    def _get_face_ref(self, user_id: str):
        return self._user_face_refs.get(user_id)

    def has_registered_face(self, user_id: str = "default") -> bool:
        return user_id in self._user_face_refs

    # ═══════════════════════════════════════════════════════════════
    # 人脸注册
    # ═══════════════════════════════════════════════════════════════

    def register_face(self, image_bytes: bytes, user_id: str) -> dict:
        """注册用户人脸 + 训练 LBPH 识别器"""
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = self.cv2.imdecode(nparr, self.cv2.IMREAD_COLOR)
        if img is None:
            return {"success": False, "error": "解码图片失败"}

        faces = self._detect_faces_dnn(img) if self.model_loaded else self._detect_faces_haar(img)

        if len(faces) == 0:
            return {"success": False, "error": "未检测到人脸，请正对摄像头"}
        if len(faces) > 1:
            return {"success": False, "error": f"检测到 {len(faces)} 张人脸，请确保画面中只有您"}

        x1, y1, x2, y2 = faces[0]["bbox"]
        pad_w = int((x2 - x1) * 0.2)
        pad_h = int((y2 - y1) * 0.5)
        x1 = max(0, x1 - pad_w)
        y1 = max(0, y1 - pad_h)
        x2 = min(img.shape[1], x2 + pad_w)
        y2 = min(img.shape[0], y2 + pad_h)

        face_crop = img[y1:y2, x1:x2]
        gray = self.cv2.cvtColor(face_crop, self.cv2.COLOR_BGR2GRAY)

        # 用多张增强图训练 LBPH（提高鲁棒性）
        samples = [gray]
        labels = [1]  # label=1 表示注册用户（必须用非0值，0会导致模型失效）

        # 生成水平翻转
        flipped = self.cv2.flip(gray, 1)
        samples.append(flipped)
        labels.append(1)

        # 训练 LBPH
        recognizer = self.cv2.face.LBPHFaceRecognizer_create(
            radius=2, neighbors=10, grid_x=8, grid_y=8, threshold=120.0
        )
        recognizer.train(samples, np.array(labels, dtype=np.int32))

        # 保存到用户专属文件
        face_path = _user_face_path(user_id)
        model_path = _user_model_path(user_id)
        self.cv2.imwrite(face_path, face_crop)
        recognizer.write(model_path)

        # 存入内存
        self._user_face_refs[user_id] = face_crop
        self._user_recognizers[user_id] = recognizer

        logger.info(f"用户 '{user_id}' LBPH 人脸注册完成: {face_crop.shape[1]}x{face_crop.shape[0]}")
        return {
            "success": True,
            "message": "人脸注册成功",
            "user_id": user_id,
            "face_size": [x2 - x1, y2 - y1],
            "model": self.model_name,
        }

    def clear_registration(self, user_id: str) -> bool:
        """清除指定用户的注册"""
        face_path = _user_face_path(user_id)
        model_path = _user_model_path(user_id)
        for p in [face_path, model_path]:
            if os.path.exists(p):
                try:
                    os.remove(p)
                except Exception:
                    pass
        self._user_face_refs.pop(user_id, None)
        self._user_recognizers.pop(user_id, None)
        logger.info(f"用户 '{user_id}' 注册已清除")
        return True

    # ═══════════════════════════════════════════════════════════════
    # 核心检测
    # ═══════════════════════════════════════════════════════════════

    def detect(self, image_bytes: bytes, user_id: str = "default") -> dict:
        """
        AI 视觉模型人脸安全检测
        1. ResNet-10 SSD DNN 检测 → 人脸位置 + CNN 置信度
        2. 人脸数判定: 0=无人, 1=单人安全, >=2=多人危险
        3. LBPH 人脸识别 → 身份验证（按 user_id 隔离）
        """
        t0 = time.time()

        nparr = np.frombuffer(image_bytes, np.uint8)
        img = self.cv2.imdecode(nparr, self.cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("解码图片失败")

        faces = self._detect_faces_dnn(img) if self.model_loaded else self._detect_faces_haar(img)

        face_count = len(faces)
        elapsed = round((time.time() - t0) * 1000, 1)

        # 安全判定
        if face_count == 0:
            safety_label = "无人"
            safety_class = 0
            is_safe = False
        elif face_count == 1:
            safety_label = "单人(安全)"
            safety_class = 1
            is_safe = True
        else:
            safety_label = "多人(危险)"
            safety_class = 2
            is_safe = False

        avg_conf = round(np.mean([f["confidence"] for f in faces]).item(), 4) if faces else 0.0

        # LBPH 身份验证（仅单人 + 该用户已注册时）
        is_verified = False
        verified_confidence = 0.0
        recognizer = self._get_recognizer(user_id)
        face_ref = self._get_face_ref(user_id)

        if face_count == 1 and recognizer is not None and face_ref is not None:
            x1, y1, x2, y2 = faces[0]["bbox"]
            # 添加与注册时相同的 padding，确保人脸比例一致
            pad_w = int((x2 - x1) * 0.2)
            pad_h = int((y2 - y1) * 0.5)
            x1p = max(0, x1 - pad_w)
            y1p = max(0, y1 - pad_h)
            x2p = min(img.shape[1], x2 + pad_w)
            y2p = min(img.shape[0], y2 + pad_h)
            face_roi = img[y1p:y2p, x1p:x2p]
            if face_roi.size > 0:
                is_verified, verified_confidence = self._verify_lbph(face_roi, recognizer, face_ref)
                if not is_verified:
                    # 回退：用原始 tight bbox 再试一次
                    face_roi_tight = img[y1:y2, x1:x2]
                    if face_roi_tight.size > 0:
                        is_verified2, conf2 = self._verify_lbph(face_roi_tight, recognizer, face_ref)
                        if is_verified2 and conf2 > verified_confidence:
                            is_verified, verified_confidence = is_verified2, conf2

        return {
            "face_count": face_count,
            "faces": faces,
            "safety_label": safety_label,
            "safety_class": safety_class,
            "is_safe": is_safe,
            "is_verified": is_verified,
            "verified_confidence": round(verified_confidence, 4),
            "confidence": avg_conf,
            "inference_time_ms": elapsed,
            "model": self.model_name,
            "framework": self.framework,
        }

    # ═══════════════════════════════════════════════════════════════
    # DNN 人脸检测 (ResNet-10 SSD)
    # ═══════════════════════════════════════════════════════════════

    def _detect_faces_dnn(self, img):
        h, w = img.shape[:2]
        blob = self.cv2.dnn.blobFromImage(
            img, scalefactor=1.0, size=(300, 300),
            mean=(104.0, 177.0, 123.0), swapRB=False, crop=False
        )
        self.net.setInput(blob)
        detections = self.net.forward()

        faces = []
        for i in range(detections.shape[2]):
            confidence = float(detections[0, 0, i, 2])
            if confidence < 0.5:
                continue
            x1 = int(detections[0, 0, i, 3] * w)
            y1 = int(detections[0, 0, i, 4] * h)
            x2 = int(detections[0, 0, i, 5] * w)
            y2 = int(detections[0, 0, i, 6] * h)
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(w, x2), min(h, y2)
            if x2 <= x1 or y2 <= y1:
                continue
            faces.append({"bbox": [x1, y1, x2, y2], "confidence": round(confidence, 4)})

        return faces

    def _detect_faces_haar(self, img):
        gray = self.cv2.cvtColor(img, self.cv2.COLOR_BGR2GRAY)
        raw = self.face_cascade.detectMultiScale(
            gray, scaleFactor=1.1, minNeighbors=5, minSize=(40, 40)
        )
        return [{"bbox": [int(x), int(y), int(x+w), int(y+h)], "confidence": 1.0}
                for (x, y, w, h) in raw]

    # ═══════════════════════════════════════════════════════════════
    # LBPH 人脸识别验证
    # ═══════════════════════════════════════════════════════════════

    def _verify_lbph(self, face_roi, recognizer, face_ref) -> tuple:
        """LBPH 人脸识别验证（使用指定用户的模型）"""
        try:
            gray = self.cv2.cvtColor(face_roi, self.cv2.COLOR_BGR2GRAY)
            target_w = face_ref.shape[1]
            target_h = face_ref.shape[0]
            gray = self.cv2.resize(gray, (target_w, target_h))

            label, distance = recognizer.predict(gray)
            is_match = (label == 1 and distance >= 0)

            if is_match and distance < 200:
                confidence = max(0.0, min(1.0, 1.0 - (distance / 150.0)))
            elif is_match:
                confidence = 0.1
            else:
                confidence = 0.0

            verified = is_match and confidence > 0.3

            logger.info(f"LBPH验证: label={label}, distance={distance:.1f}, confidence={confidence:.4f}, verified={verified}")
            return verified, round(confidence, 4)

        except Exception as e:
            logger.warning(f"LBPH 验证异常: {e}")
            return False, 0.0

    # ═══════════════════════════════════════════════════════════════
    # 标注绘制
    # ═══════════════════════════════════════════════════════════════

    def draw_annotations(self, image_bytes: bytes, detect_result: dict) -> bytes:
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = self.cv2.imdecode(nparr, self.cv2.IMREAD_COLOR)
        if img is None:
            return image_bytes

        is_safe = detect_result.get("is_safe", False)
        is_verified = detect_result.get("is_verified", False)

        # 顶部安全状态条
        bar_color = (34, 197, 94) if is_safe else (239, 68, 68)
        self.cv2.rectangle(img, (0, 0), (img.shape[1], 36), bar_color, -1)
        status = f"{'SAFE' if is_safe else 'UNSAFE'} | {detect_result.get('safety_label','?')}"
        if is_verified:
            conf = detect_result.get("verified_confidence", 0)
            status += f" | VERIFIED {(conf*100):.0f}%"
        elif detect_result.get("face_count", 0) == 1 and not is_verified:
            status += " | UNKNOWN"
        self.cv2.putText(img, status, (8, 26), self.cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)

        # 人脸框
        for face in detect_result.get("faces", []):
            x1, y1, x2, y2 = face["bbox"]
            conf = face.get("confidence", 0)
            if is_verified:
                color = (34, 197, 94)  # 绿: 已验证
                label = f"YOU {conf:.2f}"
            elif detect_result.get("face_count", 0) == 1:
                color = (251, 191, 36)  # 黄: 单人但未验证
                label = f"UNKNOWN {conf:.2f}"
            else:
                color = (239, 68, 68)  # 红: 多人
                label = f"STRANGER {conf:.2f}"

            self.cv2.rectangle(img, (x1, y1), (x2, y2), color, 2)
            (lw, lh), _ = self.cv2.getTextSize(label, self.cv2.FONT_HERSHEY_SIMPLEX, 0.45, 2)
            self.cv2.rectangle(img, (x1, y1 - lh - 8), (x1 + lw + 8, y1), color, -1)
            self.cv2.putText(img, label, (x1 + 4, y1 - 4),
                           self.cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 2)

        # 底部模型信息
        info = f"AI: {detect_result.get('model', '?')} | {detect_result.get('framework', '')[:30]}"
        self.cv2.putText(img, info, (8, img.shape[0] - 8),
                       self.cv2.FONT_HERSHEY_SIMPLEX, 0.3, (180, 180, 180), 1)

        _, buf = self.cv2.imencode('.jpg', img, [self.cv2.IMWRITE_JPEG_QUALITY, 90])
        return buf.tobytes()
