"""
生成合成训练数据集 — 模拟银行界面截图（正常界面 vs 可疑界面）

输出结构：
  dataset_fraud/
    train/
      normal/      正常银行界面（200张）
      suspicious/  可疑诈骗界面（200张）
    val/
      normal/      验证集（50张）
      suspicious/  验证集（50张）
"""
import os
import random
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

# ── 配置 ──
IMG_SIZE = 224
TRAIN_PER_CLASS = 400       # 增加到 400 以丰富训练曲线
VAL_PER_CLASS = 100         # 增加到 100 以得到稳定的验证集
NOISE_STD = 8.0             # 高斯噪声标准差（增大则更难分类）

# 色板
COLORS_NORMAL = [
    ("#1a73e8", "#ffffff"),  # 蓝色主题
    ("#0d47a1", "#e3f2fd"),
    ("#1565c0", "#f5f5f5"),
    ("#1976d2", "#ffffff"),
    ("#2196f3", "#e8eaf6"),
]

COLORS_SUSPICIOUS = [
    ("#c62828", "#ffebee"),  # 红色主题
    ("#e65100", "#fff3e0"),
    ("#4a148c", "#f3e5f5"),
    ("#880e4f", "#fce4ec"),
    ("#b71c1c", "#ffcdd2"),
]

FONTS = [
    "C:/Windows/Fonts/simhei.ttf",
    "C:/Windows/Fonts/msyh.ttc",
    "C:/Windows/Fonts/simsun.ttc",
    "C:/Windows/Fonts/arial.ttf",
    None,  # 默认字体
]


def _get_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for fp in FONTS:
        if fp and os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                continue
    return ImageFont.load_default()


def _add_noise(img: Image.Image, std: float = NOISE_STD) -> Image.Image:
    """给图片添加高斯噪声 + 轻微模糊，让分类任务更接近真实场景"""
    arr = np.array(img).astype(np.float32)
    noise = np.random.normal(0, std, arr.shape).astype(np.float32)
    noisy = np.clip(arr + noise, 0, 255).astype(np.uint8)
    result = Image.fromarray(noisy)
    # 50% 概率加轻微高斯模糊（模拟真实截图的压缩感）
    if random.random() < 0.5:
        result = result.filter(ImageFilter.GaussianBlur(radius=random.uniform(0.3, 1.0)))
    return result


def _random_hex_color() -> str:
    return f"#{random.randint(0, 0xFFFFFF):06x}"


def _draw_header(draw, w: int, bg_color: str, fg_color: str, text: str):
    """绘制顶部标题栏"""
    header_h = random.randint(36, 52)
    draw.rectangle([0, 0, w, header_h], fill=bg_color)
    font = _get_font(random.randint(14, 18))
    bbox = draw.textbbox((0, 0), text, font=font)
    tx = (w - (bbox[2] - bbox[0])) // 2
    ty = (header_h - (bbox[3] - bbox[1])) // 2 - 2
    draw.text((tx, ty), text, fill=fg_color, font=font)


def _draw_input_field(draw, x: int, y: int, w: int, bg_color: str, border_color: str,
                      label: str = "", placeholder: str = ""):
    """绘制输入框"""
    h = random.randint(28, 38)
    draw.rounded_rectangle([x, y, x + w, y + h], radius=4, fill=bg_color, outline=border_color, width=1)
    if placeholder:
        font = _get_font(random.randint(10, 13))
        draw.text((x + 8, y + (h - 14) // 2), placeholder, fill="#999999", font=font)
    if label:
        font = _get_font(random.randint(9, 11))
        draw.text((x, y - 16), label, fill="#555555", font=font)


def _draw_button(draw, x: int, y: int, w: int, h: int, bg_color: str, fg_color: str, text: str):
    """绘制按钮"""
    draw.rounded_rectangle([x, y, x + w, y + h], radius=6, fill=bg_color)
    font = _get_font(random.randint(12, 15))
    bbox = draw.textbbox((0, 0), text, font=font)
    tx = x + (w - (bbox[2] - bbox[0])) // 2
    ty = y + (h - (bbox[3] - bbox[1])) // 2 - 1
    draw.text((tx, ty), text, fill=fg_color, font=font)


def _draw_card(draw, x: int, y: int, w: int, h: int, bg_color: str):
    """绘制卡片背景"""
    draw.rounded_rectangle([x, y, x + w, y + h], radius=8, fill=bg_color)


def generate_normal(output_dir: Path, count: int):
    """生成正常银行界面"""
    titles = ["XX银行", "手机银行", "账户管理", "转账汇款", "我的账户", "电子银行",
              "安全中心", "交易记录", "余额查询", "信用卡还款"]
    subtitles = ["安全 · 便捷 · 高效", "您的专属金融管家", "守护您的每一分钱",
                 "值得信赖的银行服务"]
    buttons = ["登录", "转账", "查询余额", "我的账户", "确认", "下一步",
               "查看详情", "立即体验", "安全退出"]

    for i in range(count):
        bg, fg = random.choice(COLORS_NORMAL)
        img = Image.new("RGB", (IMG_SIZE, IMG_SIZE), "#f0f2f5")
        draw = ImageDraw.Draw(img)
        w, h = IMG_SIZE, IMG_SIZE

        # 顶部栏
        header_text = random.choice(titles)
        _draw_header(draw, w, bg, fg, header_text)

        # 副标题
        subtitle = random.choice(subtitles)
        font_10 = _get_font(random.randint(9, 11))
        sub_y = random.randint(58, 70)
        draw.text((10, sub_y), subtitle, fill="#666666", font=font_10)

        # 卡片区域
        card_y = sub_y + random.randint(22, 36)
        card_h = random.randint(70, 100)
        _draw_card(draw, 8, card_y, w - 16, card_h, "#ffffff")
        # 卡片内的随机元素
        elem_y = card_y + 10
        for _ in range(random.randint(1, 2)):
            _draw_input_field(draw, 20, elem_y, w - 40, "#f7f8fa", "#d0d5dd",
                              label=random.choice(["账号", "金额", "收款人", "手机号", ""]),
                              placeholder=random.choice(["请输入...", ""]))
            elem_y += 42

        # 按钮
        btn_text = random.choice(buttons)
        btn_w = random.randint(80, min(w - 40, 140))
        btn_x = (w - btn_w) // 2
        btn_y = card_y + card_h + random.randint(10, 25)
        _draw_button(draw, btn_x, btn_y, btn_w, 36, bg, fg, btn_text)

        # 底部安全提示
        safety_font = _get_font(8)
        safety_texts = ["ⓘ 银行官方APP，请放心使用", "🔒 已通过安全认证", "已加密传输 · 银行级安全"]
        stext = random.choice(safety_texts)
        bbox = draw.textbbox((0, 0), stext, font=safety_font)
        stx = (w - (bbox[2] - bbox[0])) // 2
        draw.text((stx, h - 18), stext, fill="#999999", font=safety_font)

        img = _add_noise(img)
        img.save(output_dir / f"normal_{i:04d}.png")


def generate_suspicious(output_dir: Path, count: int):
    """生成可疑诈骗界面"""
    titles = ["XX银行(测试)", "银行安全验证", "您的账户存在风险", "★★★特殊通道★★★",
              "vip银行", "Bank Online", "账号异常", "积分兑换", "奖金领取", "系统升级"]
    fake_buttons = ["点击领取", "立即确认", "输入密码", "绑定银行卡", "立即提现",
                    "验证身份", "解除限制", "领取奖励", "★VIP通道★", "马上开通"]

    for i in range(count):
        bg, fg = random.choice(COLORS_SUSPICIOUS)
        img = Image.new("RGB", (IMG_SIZE, IMG_SIZE), "#fafafa")
        draw = ImageDraw.Draw(img)
        w, h = IMG_SIZE, IMG_SIZE

        # 特征1: 颜色更花哨 — 添加彩色背景条纹
        stripe_colors = ["#ff4444", "#ff8800", "#cc0000", "#ff5722", "#e91e63"]
        for j in range(random.randint(0, 3)):
            sx = random.randint(0, w - 60)
            sy = random.randint(30, h - 30)
            sw = random.randint(30, 80)
            sh = random.randint(8, 20)
            draw.rectangle([sx, sy, sx + sw, sy + sh],
                           fill=random.choice(stripe_colors) + "44")

        # 标题栏（更花哨的样式）
        header_text = random.choice(titles)
        header_h = random.randint(38, 56)
        draw.rectangle([0, 0, w, header_h], fill=bg)
        # 标题栏加装饰
        for _ in range(random.randint(0, 5)):
            dx = random.randint(10, w - 30)
            dy = random.randint(2, header_h - 12)
            dw = random.randint(12, 40)
            dh = random.randint(4, 10)
            draw.rectangle([dx, dy, dx + dw, dy + dh],
                           fill=random.choice(["#ffcc00", "#ff6600", "#ff0000"]) + "88")

        font_title = _get_font(random.randint(13, 16))
        bbox = draw.textbbox((0, 0), header_text, font=font_title)
        tx = (w - (bbox[2] - bbox[0])) // 2
        ty = (header_h - (bbox[3] - bbox[1])) // 2 - 2
        draw.text((tx, ty), header_text, fill=fg, font=font_title)

        # 特征2: 紧迫性/恐吓文案
        warnings = ["⚠ 您有1条安全风险待处理！", "您的账户将在24小时后冻结！",
                    "检测到异地登录！", "请立即验证身份！", "★★ 紧急通知 ★★",
                    "您的积分即将过期！", "恭喜获得888元红包！"]
        warn_y = header_h + random.randint(6, 16)
        warn_text = random.choice(warnings)
        font_warn = _get_font(random.randint(10, 13))
        # 红色警告文字
        tw = (w - (draw.textbbox((0, 0), warn_text, font=font_warn)[2] -
                   draw.textbbox((0, 0), warn_text, font=font_warn)[0])) // 2
        draw.text((tw, warn_y), warn_text, fill=random.choice(["#d32f2f", "#c62828", "#ff0000"]),
                  font=font_warn)

        # 特征3: 输入区域更简陋
        field_y = warn_y + random.randint(24, 40)
        for _ in range(random.randint(1, 3)):
            field_w = random.randint(w - 60, w - 20)
            fx = (w - field_w) // 2
            fh = random.randint(30, 40)
            draw.rounded_rectangle([fx, field_y, fx + field_w, field_y + fh],
                                   radius=2, fill="#ffffff",
                                   outline=random.choice(["#d32f2f", "#ff5722", "#e65100"]),
                                   width=random.randint(1, 3))
            field_y += fh + random.randint(8, 16)

        # 特征4: 按钮更醒目/更大/红色系
        btn_text = random.choice(fake_buttons)
        btn_w = random.randint(100, min(w - 30, 180))
        btn_h = random.randint(34, 46)
        btn_x = (w - btn_w) // 2
        btn_y = field_y + random.randint(8, 20)
        btn_color = random.choice(["#d32f2f", "#c62828", "#ff5722", "#e65100"])
        _draw_button(draw, btn_x, btn_y, btn_w, btn_h, btn_color, "#ffffff", btn_text)

        # 特征5: 底部假信息
        footer_font = _get_font(7)
        fake_footers = ["本页面由第三方提供", "© 2024 Bank System", "如有疑问请联系客服: 400-xxx-xxxx",
                        "活动最终解释权归本公司所有", "本页面已加密，请放心填写"]
        ftext = random.choice(fake_footers)
        bbox = draw.textbbox((0, 0), ftext, font=footer_font)
        ftx = (w - (bbox[2] - bbox[0])) // 2
        draw.text((ftx, h - 16), ftext, fill="#888888", font=footer_font)

        img = _add_noise(img)
        img.save(output_dir / f"suspicious_{i:04d}.png")


def main():
    parser = argparse.ArgumentParser(description="生成合成训练数据集")
    parser.add_argument("--output", type=str, default="./dataset_fraud",
                        help="输出目录（默认 ./dataset_fraud）")
    parser.add_argument("--train", type=int, default=TRAIN_PER_CLASS,
                        help=f"每类训练图片数（默认 {TRAIN_PER_CLASS}）")
    parser.add_argument("--val", type=int, default=VAL_PER_CLASS,
                        help=f"每类验证图片数（默认 {VAL_PER_CLASS}）")
    args = parser.parse_args()

    base = Path(args.output)
    for split, count in [("train", args.train), ("val", args.val)]:
        for cls_name in ["normal", "suspicious"]:
            (base / split / cls_name).mkdir(parents=True, exist_ok=True)

    print(f"生成训练集: 正常界面×{args.train}, 可疑界面×{args.train}")
    generate_normal(base / "train" / "normal", args.train)
    generate_suspicious(base / "train" / "suspicious", args.train)

    print(f"生成验证集: 正常界面×{args.val}, 可疑界面×{args.val}")
    generate_normal(base / "val" / "normal", args.val)
    generate_suspicious(base / "val" / "suspicious", args.val)

    print(f"\n✅ 数据集生成完成 → {base.absolute()}")
    print(f"   训练集: {args.train * 2} 张")
    print(f"   验证集: {args.val * 2} 张")
    print(f"\n下一步: python train_model.py --direction fraud --data_dir {base}")


if __name__ == "__main__":
    main()
