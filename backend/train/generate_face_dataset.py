"""生成合成人脸安全数据集 — 模拟摄像头画面（3分类，含遮挡/姿态变化）

输出结构：
  dataset_face/
    train/
      class_0/    无人（各种室内场景）
      class_1/    单人安全（正面/低头/侧脸/手遮脸/遮挡物）
      class_2/    多人危险（2-5人脸，部分遮挡）
    val/
      class_0/    无人（50张）
      class_1/    单人安全（50张）
      class_2/    多人危险（50张）
"""
import math as _math
import os
import random
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

# ── 配置 ──
IMG_SIZE = 224
TRAIN_PER_CLASS = 300       # 每类训练数
VAL_PER_CLASS = 75          # 每类验证数
NOISE_STD = 28.0            # 模拟摄像头噪点（加大噪声，避免过拟合）
CLASS_NAMES = ["无人", "单人(安全)", "多人(危险)"]

SKIN_TONES = [
    (255, 220, 190), (245, 200, 170), (230, 180, 150),
    (255, 210, 175), (240, 195, 160), (220, 170, 140),
]

BG_COLORS = [
    (240, 235, 225), (230, 225, 215), (235, 228, 218),
    (225, 220, 210), (245, 238, 230), (200, 195, 185),
    (210, 200, 180), (190, 180, 160), (220, 210, 195),
]

LIGHTING_BIAS = [-35, -25, -15, -5, 0, 5, 15, 25, 35]

# 人脸姿态类型（用于单人场景增加难度）
POSE_TYPES = ["frontal", "looking_down", "side_profile", "hand_cover", "object_occlusion"]


def _bg_gradient(w: int, h: int) -> np.ndarray:
    """模拟房间光照渐变背景"""
    bgr = np.clip(random.choice(BG_COLORS)[0] + random.randint(-15, 15), 0, 255)
    bgg = np.clip(random.choice(BG_COLORS)[1] + random.randint(-15, 15), 0, 255)
    bgb = np.clip(random.choice(BG_COLORS)[2] + random.randint(-15, 15), 0, 255)
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    for y in range(h):
        ratio = 0.85 + 0.15 * (1 - y / h)
        arr[y, :, 0] = np.clip(bgr * ratio, 0, 255).astype(np.uint8)
        arr[y, :, 1] = np.clip(bgg * ratio, 0, 255).astype(np.uint8)
        arr[y, :, 2] = np.clip(bgb * ratio, 0, 255).astype(np.uint8)
    return arr


def _draw_face(draw: ImageDraw.Draw, cx: int, cy: int, size: int, tone: tuple,
               angle: float = 0.0, occlude_region: str = None):
    """绘制一个标准人脸椭圆+五官；支持旋转和部分遮挡"""
    rw = int(size * 0.42)
    rh = int(size * 0.55)

    # 脸部椭圆
    bbox = [cx - rw, cy - rh, cx + rw, cy + rh]
    draw.ellipse(bbox, fill=tone, outline=(180, 140, 110), width=1)

    # 如果指定遮挡区域，用肤色/深色矩形覆盖
    if occlude_region:
        _draw_occlusion(draw, cx, cy, rw, rh, occlude_region)

    # 眼睛
    eye_w = max(3, rw // 5)
    eye_h = max(3, rh // 5)
    eye_ox = rw // 3
    eye_oy = rh // 5

    for sign in [-1, 1]:
        draw.ellipse([cx + sign * eye_ox - eye_w, cy - eye_oy - eye_h,
                      cx + sign * eye_ox + eye_w, cy - eye_oy + eye_h],
                     fill=(255, 255, 255), outline=(60, 60, 60))
        pupil_r = max(1, eye_w // 2)
        draw.ellipse([cx + sign * eye_ox - pupil_r, cy - eye_oy - pupil_r,
                      cx + sign * eye_ox + pupil_r, cy - eye_oy + pupil_r],
                     fill=(40, 40, 40))

    # 眉毛
    brow_w = eye_w + 2
    brow_h = 2
    brow_y = cy - eye_oy - eye_h - 4
    for sign in [-1, 1]:
        draw.rectangle([cx + sign * eye_ox - brow_w, brow_y,
                        cx + sign * eye_ox + brow_w, brow_y + brow_h],
                       fill=(80 + random.randint(-20, 20), 55, 35))

    # 鼻子
    nose_y = cy + rh // 6
    draw.ellipse([cx - 3, nose_y - rh // 10, cx + 3, nose_y + rh // 10],
                 fill=(200, 160, 130))

    # 嘴巴
    mouth_y = cy + rh // 3
    mouth_w = rw // 3
    mouth_h = rh // 6
    draw.arc([cx - mouth_w, mouth_y - mouth_h, cx + mouth_w, mouth_y + mouth_h],
             start=0, end=180, fill=(180, 100, 100), width=2)


def _draw_occlusion(draw, cx, cy, rw, rh, region):
    """在人脸区域添加遮挡物"""
    if region == "hand_cover":
        # 模拟手遮住下半脸
        x0 = cx - rw
        y0 = cy
        x1 = cx + rw
        y1 = cy + rh + 5
        draw.rectangle([x0, y0, x1, y1],
                       fill=(random.randint(190, 240), random.randint(160, 210), random.randint(130, 180)))
        # 手指纹理
        for fy in range(y0 + 5, y1, 8):
            draw.line([(x0, fy), (x1, fy + 2)], fill=(170, 140, 110), width=1)
    elif region == "object_occlusion":
        # 随机物体遮挡（杯子/手机/书本）
        oc_x = cx + random.randint(-rw // 2, rw // 2)
        oc_y = cy + random.randint(-rh // 4, rh // 2)
        oc_w = random.randint(rw // 2, rw)
        oc_h = random.randint(rh // 3, rh)
        oc_color = (random.randint(40, 180), random.randint(40, 180), random.randint(40, 180))
        draw.rectangle([oc_x - oc_w // 2, oc_y - oc_h // 2,
                        oc_x + oc_w // 2, oc_y + oc_h // 2],
                       fill=oc_color, outline=(80, 80, 80), width=1)


def _add_noise(img: Image.Image) -> Image.Image:
    """高斯噪声 + 随机模糊"""
    arr = np.array(img).astype(np.float32)
    std = NOISE_STD + random.uniform(-4, 4)
    noise = np.random.normal(0, std, arr.shape).astype(np.float32)
    bias = random.choice(LIGHTING_BIAS)
    noisy = np.clip(arr + noise + bias, 0, 255).astype(np.uint8)
    result = Image.fromarray(noisy)
    if random.random() < 0.55:
        result = result.filter(ImageFilter.GaussianBlur(radius=random.uniform(0.4, 1.6)))
    return result


# ── 无人场景 ──
def generate_class_0(output_dir: Path, count: int):
    elements = ["desk", "chair", "wall", "window", "door", "bookshelf",
                "plant", "lamp", "monitor", "keyboard", "", "desk_lamp"]
    for i in range(count):
        w = h = IMG_SIZE
        bg_arr = _bg_gradient(w, h)
        img = Image.fromarray(bg_arr)
        draw = ImageDraw.Draw(img)
        for _ in range(random.randint(1, 3)):
            elem = random.choice(elements)
            if not elem:
                continue
            rx = random.randint(10, w - 60)
            ry = random.randint(30, h - 50)
            rw_ = random.randint(20, 60)
            rh_ = random.randint(15, 80)
            color = (random.randint(100, 200), random.randint(90, 180), random.randint(80, 160))
            draw.rectangle([rx, ry, rx + rw_, ry + rh_], fill=color, outline=(150, 140, 120))
            if elem == "window":
                inner = (random.randint(170, 240), random.randint(180, 240), random.randint(200, 250))
                draw.rectangle([rx + 3, ry + 3, rx + rw_ - 3, ry + rh_ - 3], fill=inner)
                mx, my = rx + rw_ // 2, ry + rh_ // 2
                draw.line([mx, ry + 3, mx, ry + rh_ - 3], fill=(180, 170, 150), width=2)
                draw.line([rx + 3, my, rx + rw_ - 3, my], fill=(180, 170, 150), width=2)
        img = _add_noise(img)
        img.save(output_dir / f"empty_{i:04d}.png")


# ── 单人场景（增加姿态/遮挡变化）──
def generate_class_1(output_dir: Path, count: int):
    for i in range(count):
        w = h = IMG_SIZE
        bg_arr = _bg_gradient(w, h)
        img = Image.fromarray(bg_arr)
        draw = ImageDraw.Draw(img)

        # 人脸基础位置（偏中心，有随机偏移）
        cx = w // 2 + random.randint(-35, 35)
        cy = h // 2 + random.randint(-25, 25)
        face_size = random.randint(60, 145)
        tone = random.choice(SKIN_TONES)

        # 随机选择姿态（75%正面，25%挑战性姿态）
        if random.random() < 0.25:
            pose = random.choice(["looking_down", "side_profile", "hand_cover", "object_occlusion"])
        else:
            pose = "frontal"

        if pose == "frontal":
            _draw_face(draw, cx, cy, face_size, tone)
        elif pose == "looking_down":
            # 低头：脸部下移，大小缩小（模拟头部下垂）
            cy_d = cy + int(face_size * 0.3)
            sz_d = int(face_size * 0.78)
            _draw_face(draw, cx, cy_d, sz_d, tone)
            # 头顶加头发区域
            hair_color = (random.randint(20, 80), random.randint(15, 60), random.randint(10, 50))
            hair_top = cy_d - int(sz_d * 0.55)
            draw.ellipse([cx - int(sz_d * 0.45), hair_top,
                          cx + int(sz_d * 0.45), hair_top + int(sz_d * 0.5)],
                         fill=hair_color)
        elif pose == "side_profile":
            # 侧脸：椭圆压窄，五官偏移到一侧
            rw_s = int(face_size * 0.28)
            rh_s = int(face_size * 0.55)
            draw.ellipse([cx - rw_s, cy - rh_s, cx + rw_s, cy + rh_s],
                         fill=tone, outline=(180, 140, 110), width=1)
            # 单眼
            eye_w = max(2, rw_s // 4)
            draw.ellipse([cx - rw_s // 3 - eye_w, cy - rh_s // 5 - eye_w,
                          cx - rw_s // 3 + eye_w, cy - rh_s // 5 + eye_w],
                         fill=(255, 255, 255), outline=(60, 60, 60))
            pupil_r = max(1, eye_w // 2)
            draw.ellipse([cx - rw_s // 3 - pupil_r, cy - rh_s // 5 - pupil_r,
                          cx - rw_s // 3 + pupil_r, cy - rh_s // 5 + pupil_r],
                         fill=(40, 40, 40))
            # 鼻子突出
            draw.ellipse([cx + rw_s // 2 - 2, cy + rh_s // 6 - 3,
                          cx + rw_s // 2 + 5, cy + rh_s // 6 + 3],
                         fill=(200, 160, 130))
        elif pose == "hand_cover":
            # 正常脸 + 手遮挡下半部
            _draw_face(draw, cx, cy, face_size, tone, occlude_region="hand_cover")
        elif pose == "object_occlusion":
            # 正常脸 + 随机物体遮挡
            _draw_face(draw, cx, cy, face_size, tone, occlude_region="object_occlusion")

        img = _add_noise(img)
        img.save(output_dir / f"single_{i:04d}.png")


# ── 多人场景 ──
def generate_class_2(output_dir: Path, count: int):
    for i in range(count):
        w = h = IMG_SIZE
        bg_arr = _bg_gradient(w, h)
        img = Image.fromarray(bg_arr)
        draw = ImageDraw.Draw(img)

        num_faces = random.randint(2, 5)
        placed = []
        for _ in range(num_faces):
            for attempt in range(25):
                cx_f = random.randint(35, w - 35)
                cy_f = random.randint(35, h - 35)
                fs = random.randint(40, 95)

                # 允许部分重叠（模拟真实人群）
                too_close = False
                for px, py, ps in placed:
                    dist = ((cx_f - px) ** 2 + (cy_f - py) ** 2) ** 0.5
                    if dist < (fs + ps) * 0.28:  # 比之前更宽松，允许重叠
                        too_close = True
                        break

                if not too_close or attempt >= 18:
                    placed.append((cx_f, cy_f, fs))
                    tone = random.choice(SKIN_TONES)
                    # 多人类中有 20% 的人脸被轻微遮挡
                    oc = "hand_cover" if random.random() < 0.15 else None
                    _draw_face(draw, cx_f, cy_f, fs, tone, occlude_region=oc)
                    break

        img = _add_noise(img)
        img.save(output_dir / f"multi_{i:04d}.png")


def main():
    parser = argparse.ArgumentParser(description="生成人脸安全检测合成数据集（含姿态/遮挡变化）")
    parser.add_argument("--output", type=str, default="./dataset_face", help="输出目录")
    parser.add_argument("--train", type=int, default=TRAIN_PER_CLASS, help="每类训练数")
    parser.add_argument("--val", type=int, default=VAL_PER_CLASS, help="每类验证数")
    args = parser.parse_args()

    base = Path(args.output)
    for split, count in [("train", args.train), ("val", args.val)]:
        for cls_id in range(3):
            (base / split / f"class_{cls_id}").mkdir(parents=True, exist_ok=True)

    print(f"生成训练集: 无人×{args.train}, 单人×{args.train}, 多人×{args.train}")
    generate_class_0(base / "train" / "class_0", args.train)
    generate_class_1(base / "train" / "class_1", args.train)
    generate_class_2(base / "train" / "class_2", args.train)

    print(f"生成验证集: 无人×{args.val}, 单人×{args.val}, 多人×{args.val}")
    generate_class_0(base / "val" / "class_0", args.val)
    generate_class_1(base / "val" / "class_1", args.val)
    generate_class_2(base / "val" / "class_2", args.val)

    total = (args.train + args.val) * 3
    print(f"\n[OK] 数据集生成完成 → {base.absolute()}")
    print(f"   训练集: {args.train * 3} 张（3类，含低头/侧脸/手遮/遮挡物）")
    print(f"   验证集: {args.val * 3} 张（3类）")
    print(f"   总计:   {total} 张")
    print(f"\n下一步: python train_model.py --direction face --data_dir {base}")
