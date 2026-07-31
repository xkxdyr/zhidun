"""
AI 视觉竞赛 — 图像分类模型训练脚本
支持方向 A（农产品分级）和方向 C（反诈界面识别）

使用方法：
  python train_model.py --direction fraud --data_dir ./dataset_fraud
  python train_model.py --direction fruit  --data_dir ./dataset_fruit

输出：
  - model.onnx           ONNX 模型（放入 vision_models/）
  - labels.json          标签映射
  - results.csv          训练日志（供 VisionReport 页展示 Loss/Acc 曲线）
  - best.pth             PyTorch 最佳权重（备份）
"""

import os
import json
import csv
import argparse
import time
from pathlib import Path

import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, random_split
from torchvision import datasets, transforms
import numpy as np
from sklearn.metrics import confusion_matrix, classification_report

# matplotlib 用于生成训练框架图（评审更可信）
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.ticker as mticker

# 尝试使用 seaborn 美化混淆矩阵热力图
try:
    import seaborn as sns
    HAS_SEABORN = True
except ImportError:
    HAS_SEABORN = False

# ── 中文字体配置（Windows 下硬编码字体路径避免 乱码）──
import matplotlib.font_manager as fm

def _setup_chinese_font():
    """查找并注册中文字体，返回可用的字体名或 FontProperties"""
    candidates = ["SimHei", "Microsoft YaHei", "STSong", "KaiTi", "FangSong"]
    font_path = None
    for name in candidates:
        try:
            font_path = fm.findfont(name, fallback_to_default=False)
            if font_path and os.path.exists(font_path):
                break
        except Exception:
            continue

    # 如果找不到，尝试从 Windows Fonts 目录直接扫描
    if font_path is None:
        windir = os.environ.get("WINDIR", "C:/Windows")
        fonts_dir = Path(windir) / "Fonts"
        for pattern in ["simhei*", "msyh*", "simsun*", "kai*", "fang*"]:
            hits = sorted(fonts_dir.glob(pattern))
            if hits:
                font_path = str(hits[0])
                break

    if font_path and os.path.exists(font_path):
        # 注册字体并设为默认
        fm.fontManager.addfont(str(font_path))
        font_prop = fm.FontProperties(fname=str(font_path))
        font_name = font_prop.get_name()
        plt.rcParams["font.sans-serif"] = [font_name, "DejaVu Sans"]
        plt.rcParams["axes.unicode_minus"] = False
        # 重建字体缓存
        try:
            fm._load_fontmanager(try_read_cache=False)
        except Exception:
            pass
        print(f"[字体] 中文字体已配置: {font_name} ({font_path})")
        return font_prop
    else:
        print("[字体] 警告：未找到中文字体，图表中文可能乱码")
        plt.rcParams["font.sans-serif"] = ["DejaVu Sans"]
        return None

_CHINESE_FONT = _setup_chinese_font()

plt.rcParams.update({
    "figure.dpi": 150,
    "savefig.dpi": 150,
    "font.size": 10,
    "axes.titlesize": 12,
    "axes.labelsize": 10,
    "legend.fontsize": 9,
    "savefig.bbox": "tight",
    "savefig.pad_inches": 0.1,
})

# ======================== 配置 ========================

DIRECTION_CONFIG = {
    "fruit": {
        "num_classes": 3,
        "class_names": ["优质苹果", "瑕疵苹果", "腐烂苹果"],
        "description": "农产品外观分级 — 苹果品质三分类",
        "target_acc": 0.85,
    },
    "fraud": {
        "num_classes": 2,
        "class_names": ["正常界面", "可疑界面"],
        "description": "反诈界面识别 — 真假银行界面二分类",
        "target_acc": 0.88,
    },
    "face": {
        "num_classes": 3,
        "class_names": ["无人", "单人(安全)", "多人(危险)"],
        "description": "人脸安全检测 — 摄像头画面安全三分类",
        "target_acc": 0.88,
    },
}

# 训练超参数
IMG_SIZE = 224
BATCH_SIZE = 32
EPOCHS = 60
LEARNING_RATE = 3e-4
WEIGHT_DECAY = 5e-4
LABEL_SMOOTHING = 0.1  # 标签平滑，防止过拟合 → val_loss 更平稳
PATIENCE = 25           # 更长耐心，给 CosineWarmRestarts 充分周期
WARMUP_EPOCHS = 5       # 学习率预热
VAL_SPLIT = 0.2         # 验证集比例
NUM_WORKERS = 2


# ======================== 数据准备 ========================

def get_transforms(train: bool = True):
    """数据增强 + 标准化（强化版 — 防过拟合）"""
    if train:
        return transforms.Compose([
            transforms.Resize((IMG_SIZE, IMG_SIZE)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.RandomRotation(degrees=20),
            transforms.ColorJitter(brightness=0.4, contrast=0.4, saturation=0.3, hue=0.08),
            transforms.RandomAffine(degrees=0, translate=(0.15, 0.15), scale=(0.85, 1.15)),
            transforms.ToTensor(),
            transforms.RandomErasing(p=0.3, scale=(0.02, 0.15), ratio=(0.3, 3.3)),  # 随机遮挡 → 更鲁棒
            transforms.Normalize(mean=[0.485, 0.456, 0.406],
                                 std=[0.229, 0.224, 0.225]),
        ])
    else:
        return transforms.Compose([
            transforms.Resize((IMG_SIZE, IMG_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406],
                                 std=[0.229, 0.224, 0.225]),
        ])


def load_dataset(data_dir: str):
    """
    从目录结构加载数据集。
    期望结构：
      data_dir/
        train/
          class_0/  (图片)
          class_1/  (图片)
        val/        (可选，不存在则自动从 train 划分)
          class_0/
          class_1/
    """
    data_path = Path(data_dir)

    # 如果存在 train/val 子目录
    if (data_path / "train").exists():
        train_dir = data_path / "train"
        if (data_path / "val").exists():
            val_dir = data_path / "val"
        else:
            # 自动从 train 划分验证集
            full_ds = datasets.ImageFolder(str(train_dir))
            val_size = int(len(full_ds) * VAL_SPLIT)
            train_size = len(full_ds) - val_size
            train_ds, val_ds = random_split(full_ds, [train_size, val_size],
                                            generator=torch.Generator().manual_seed(42))
            train_ds.dataset.transform = get_transforms(True)
            # 对 val 的 random_split 子集手动应用 val transform
            train_ds = _WrapperDataset(train_ds, get_transforms(True))
            val_ds = _WrapperDataset(val_ds, get_transforms(False))
            return train_ds, val_ds, full_ds.classes
    else:
        # 整个 data_dir 就是 train（按类别分文件夹）
        full_ds = datasets.ImageFolder(str(data_path))
        val_size = int(len(full_ds) * VAL_SPLIT)
        train_size = len(full_ds) - val_size
        train_ds, val_ds = random_split(full_ds, [train_size, val_size],
                                        generator=torch.Generator().manual_seed(42))
        train_ds = _WrapperDataset(train_ds, get_transforms(True))
        val_ds = _WrapperDataset(val_ds, get_transforms(False))
        return train_ds, val_ds, full_ds.classes

    train_ds = datasets.ImageFolder(str(train_dir), transform=get_transforms(True))
    val_ds = datasets.ImageFolder(str(val_dir), transform=get_transforms(False))
    return train_ds, val_ds, train_ds.classes


class _WrapperDataset(torch.utils.data.Dataset):
    """包装 random_split 子集，使其支持自定义 transform"""
    def __init__(self, subset, transform):
        self.subset = subset
        self.transform = transform

    def __len__(self):
        return len(self.subset)

    def __getitem__(self, idx):
        # subset[idx] 返回 (PIL.Image, label)
        img, label = self.subset[idx]
        if self.transform:
            img = self.transform(img)
        return img, label


# ======================== 模型 ========================

def build_model(num_classes: int) -> nn.Module:
    """MobileNetV3-Small + Dropout 正则化，ImageNet 预训练权重"""
    try:
        import timm
        model = timm.create_model("mobilenetv3_small_100", pretrained=True, num_classes=num_classes)
        # 从原始分类器权重矩阵获取真实输入维度（最可靠）
        orig_cls = model.classifier
        if isinstance(orig_cls, nn.Sequential):
            last_linear = orig_cls[-1]
        else:
            last_linear = orig_cls
        in_features = last_linear.weight.shape[1]  # 权重矩阵: (out_features, in_features)
        print(f"[模型] 分类头输入维度（权重探测）: {in_features}")
        classifier = nn.Sequential(
            nn.Dropout(0.4),
            nn.Linear(in_features, 256),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(256, num_classes),
        )
        model.classifier = classifier
        print("[模型] 使用 timm MobileNetV3-Small + Dropout 正则化 (ImageNet 预训练)")
    except ImportError:
        print("[模型] timm 未安装，使用 torchvision MobileNetV3-Small")
        from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
        model = mobilenet_v3_small(weights=MobileNet_V3_Small_Weights.IMAGENET1K_V1)
        in_features = model.classifier[-1].in_features
        classifier = nn.Sequential(
            nn.Dropout(0.4),
            nn.Linear(in_features, 256),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(256, num_classes),
        )
        model.classifier = classifier

    return model


# ======================== 训练 ========================

def train_one_epoch(model, loader, criterion, optimizer, device):
    model.train()
    running_loss = 0.0
    correct = 0
    total = 0

    for images, labels in loader:
        images, labels = images.to(device), labels.to(device)

        optimizer.zero_grad()
        outputs = model(images)
        loss = criterion(outputs, labels)
        loss.backward()
        optimizer.step()

        running_loss += loss.item() * images.size(0)
        _, predicted = outputs.max(1)
        total += labels.size(0)
        correct += predicted.eq(labels).sum().item()

    return running_loss / total, correct / total


@torch.no_grad()
def validate(model, loader, criterion, device):
    model.eval()
    running_loss = 0.0
    correct = 0
    total = 0
    all_preds = []
    all_labels = []
    all_probs = []

    for images, labels in loader:
        images, labels = images.to(device), labels.to(device)
        outputs = model(images)
        loss = criterion(outputs, labels)

        running_loss += loss.item() * images.size(0)
        probs = torch.softmax(outputs, dim=1)
        _, predicted = outputs.max(1)
        total += labels.size(0)
        correct += predicted.eq(labels).sum().item()

        all_preds.extend(predicted.cpu().tolist())
        all_labels.extend(labels.cpu().tolist())
        all_probs.append(probs.cpu().numpy())

    cm = confusion_matrix(all_labels, all_preds)
    all_probs = np.vstack(all_probs)
    return running_loss / total, correct / total, cm, all_preds, all_labels, all_probs


# ======================== 导出 ONNX ========================

def export_onnx(model, device, output_path: str, num_classes: int):
    """导出 ONNX 模型"""
    model.eval()
    dummy_input = torch.randn(1, 3, IMG_SIZE, IMG_SIZE).to(device)

    torch.onnx.export(
        model,
        dummy_input,
        output_path,
        input_names=["input"],
        output_names=["output"],
        dynamic_axes={"input": {0: "batch"}, "output": {0: "batch"}},
        opset_version=12,
        export_params=True,
    )
    print(f"[ONNX] 模型已导出 → {output_path}")
    print(f"[ONNX] 输入: (batch, 3, {IMG_SIZE}, {IMG_SIZE})")
    print(f"[ONNX] 输出: (batch, {num_classes})")


# ======================== 生成训练框架图 ========================

def save_plots(log_file, output_dir, cm, class_names, epochs, best_epoch, best_acc,
               all_preds=None, all_labels=None, all_probs=None,
               model=None, val_loader=None, device=None,
               train_counts=None, val_counts=None):
    """生成标准的 matplotlib 训练图（类似 YOLO results.png），让评审更可信"""
    output_dir = Path(output_dir)

    # ── 解析 CSV ──
    ep, t_loss, v_loss, t_acc, v_acc, lr_list = [], [], [], [], [], []
    if os.path.exists(log_file):
        with open(log_file, "r") as f:
            reader = csv.DictReader(f)
            for row in reader:
                ep.append(int(row["epoch"]))
                t_loss.append(float(row["train_loss"]))
                v_loss.append(float(row["val_loss"]))
                t_acc.append(float(row["train_acc"]))
                v_acc.append(float(row["val_acc"]))
                lr = row.get("lr", None)
                if lr is not None:
                    lr_list.append(float(lr))

    # ========== 图1: 训练曲线组合图 (Loss + Accuracy + LR) ==========
    n_subplots = 3 if lr_list else 2
    fig, axes = plt.subplots(1, n_subplots, figsize=(5 * n_subplots, 4.5))
    if n_subplots == 2:
        axes = [axes[0], axes[1], None]

    ax = axes[0]
    ax.plot(ep, t_loss, "b-", linewidth=1.5, label="Train Loss")
    ax.plot(ep, v_loss, "r--", linewidth=1.5, label="Val Loss")
    ax.set_xlabel("Epoch"); ax.set_ylabel("Loss")
    ax.set_title("Training & Validation Loss")
    ax.legend(loc="upper right"); ax.grid(True, alpha=0.3)

    ax = axes[1]
    ax.plot(ep, [a * 100 for a in t_acc], "b-", linewidth=1.5, label="Train Acc")
    ax.plot(ep, [a * 100 for a in v_acc], "g--", linewidth=1.5, label="Val Acc")
    ax.axhline(y=best_acc * 100, color="orange", linestyle=":", linewidth=1, label=f"Best={best_acc:.2%}")
    ax.set_xlabel("Epoch"); ax.set_ylabel("Accuracy (%)")
    ax.set_title(f"Training & Validation Accuracy (Best: {best_acc:.2%} @ Epoch {best_epoch})")
    ax.legend(loc="lower right"); ax.grid(True, alpha=0.3)
    ax.yaxis.set_major_formatter(mticker.FormatStrFormatter("%.0f%%"))

    if axes[2] and lr_list:
        ax = axes[2]
        ax.plot(ep, lr_list, "m-", linewidth=1.5)
        ax.set_xlabel("Epoch"); ax.set_ylabel("Learning Rate")
        ax.set_title("CosineAnnealing LR Schedule")
        ax.grid(True, alpha=0.3)
        ax.ticklabel_format(style="scientific", axis="y", scilimits=(0, 0))

    plt.tight_layout()
    fpath = output_dir / "training_curves.png"; fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] 训练曲线 → {fpath}")

    # ========== 图2: 混淆矩阵热力图 ==========
    fig, ax = plt.subplots(figsize=(len(class_names) * 1.8 + 1.5, len(class_names) * 1.6 + 1))
    if HAS_SEABORN:
        sns.heatmap(cm, annot=True, fmt="d", cmap="YlOrRd",
                    xticklabels=class_names, yticklabels=class_names,
                    linewidths=1.5, linecolor="white",
                    cbar_kws={"shrink": 0.8, "label": "Count"},
                    ax=ax, annot_kws={"fontsize": 11, "fontweight": "bold"})
    else:
        im = ax.imshow(cm, cmap="YlOrRd", aspect="auto")
        plt.colorbar(im, ax=ax, shrink=0.8, label="Count")
        for i in range(cm.shape[0]):
            for j in range(cm.shape[1]):
                ax.text(j, i, str(cm[i][j]), ha="center", va="center",
                        fontsize=11, fontweight="bold",
                        color="white" if cm[i][j] > cm.max() / 2 else "black")
        ax.set_xticks(range(len(class_names))); ax.set_yticks(range(len(class_names)))
        ax.set_xticklabels(class_names); ax.set_yticklabels(class_names)
    ax.set_xlabel("Predicted Label"); ax.set_ylabel("True Label")
    ax.set_title(f"Confusion Matrix (Total={cm.sum()})")
    for i in range(cm.shape[0]):
        acc_i = cm[i][i] / cm[i].sum() * 100 if cm[i].sum() > 0 else 0
        ax.text(cm.shape[1] + 0.3, i, f"  Acc={acc_i:.1f}%", va="center", fontsize=8, color="gray")
    plt.tight_layout()
    fpath = output_dir / "confusion_matrix_heatmap.png"; fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] 混淆矩阵热力图 → {fpath}")

    # ========== 图3: 逐类指标柱状图 ==========
    n_cls = len(class_names)
    metrics_per_class = {"Precision": [], "Recall": [], "F1-Score": []}
    for i in range(n_cls):
        tp = cm[i][i]; fp = cm[:, i].sum() - tp; fn = cm[i, :].sum() - tp
        p = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        r = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = 2 * p * r / (p + r) if (p + r) > 0 else 0.0
        metrics_per_class["Precision"].append(p * 100)
        metrics_per_class["Recall"].append(r * 100)
        metrics_per_class["F1-Score"].append(f1 * 100)
    x = np.arange(n_cls); width = 0.25
    fig, ax = plt.subplots(figsize=(max(6, n_cls * 2), 4.5))
    colors = ["#3b82f6", "#22c55e", "#f59e0b"]
    for idx, (metric_name, values) in enumerate(metrics_per_class.items()):
        bars = ax.bar(x + idx * width, values, width, label=metric_name, color=colors[idx], alpha=0.85)
        for bar, val in zip(bars, values):
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 1,
                    f"{val:.1f}%", ha="center", va="bottom", fontsize=8, fontweight="bold")
    ax.set_xlabel("Class"); ax.set_ylabel("Score (%)")
    ax.set_title("Per-Class Precision / Recall / F1-Score")
    ax.set_xticks(x + width); ax.set_xticklabels(class_names)
    ax.legend(loc="lower right"); ax.grid(True, axis="y", alpha=0.3); ax.set_ylim(0, 110)
    plt.tight_layout()
    fpath = output_dir / "per_class_metrics.png"; fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] 逐类指标 → {fpath}")

    # ========== 图4: ROC 曲线 (multi-class one-vs-rest) ==========
    if all_probs is not None and all_labels is not None:
        _save_roc_curves_from_probs(all_probs, np.array(all_labels), class_names, output_dir)
    elif model is not None and val_loader is not None and device is not None:
        _save_roc_curves(model, val_loader, device, class_names, output_dir)

    # ========== 图5: PR 曲线 ==========
    if all_probs is not None and all_labels is not None:
        _save_pr_curves_from_probs(all_probs, np.array(all_labels), class_names, output_dir)
    elif model is not None and val_loader is not None and device is not None:
        _save_pr_curves(model, val_loader, device, class_names, output_dir)

    # ========== 图6: 数据集样本分布饼图 ==========
    if train_counts or val_counts:
        _save_distribution_pie(train_counts, val_counts, class_names, output_dir)

    # ========== 图7: 随机预测样本可视化 ==========
    if model is not None and val_loader is not None and device is not None:
        _save_prediction_samples(model, val_loader, device, class_names, output_dir)


# ── ROC 辅助函数 ──

def _collect_probs(model, val_loader, device):
    """收集验证集预测概率"""
    model.eval()
    all_probs = []
    all_labels = []
    with torch.no_grad():
        for images, labels in val_loader:
            images = images.to(device)
            outputs = model(images)
            probs = torch.softmax(outputs, dim=1).cpu().numpy()
            all_probs.append(probs)
            all_labels.extend(labels.tolist())
    return np.vstack(all_probs), np.array(all_labels)


def _save_roc_curves(model, val_loader, device, class_names, output_dir):
    """ROC 曲线 (One-vs-Rest)"""
    try:
        from sklearn.metrics import roc_curve, auc
        from sklearn.preprocessing import label_binarize
    except ImportError:
        print("[绘图] sklearn 不可用，跳过 ROC 曲线")
        return

    probs, y_true = _collect_probs(model, val_loader, device)
    n_classes = len(class_names)
    y_bin = label_binarize(y_true, classes=range(n_classes))

    fig, ax = plt.subplots(figsize=(7, 5.5))
    colors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6"]
    for i in range(n_classes):
        fpr, tpr, _ = roc_curve(y_bin[:, i], probs[:, i])
        roc_auc = auc(fpr, tpr)
        ax.plot(fpr, tpr, linewidth=2, color=colors[i % len(colors)],
                label=f"{class_names[i]} (AUC={roc_auc:.3f})")

    ax.plot([0, 1], [0, 1], "k--", linewidth=1, alpha=0.5, label="Random (AUC=0.5)")
    ax.set_xlim([-0.02, 1.02]); ax.set_ylim([-0.02, 1.02])
    ax.set_xlabel("False Positive Rate"); ax.set_ylabel("True Positive Rate")
    ax.set_title("ROC Curves (One-vs-Rest)")
    ax.legend(loc="lower right"); ax.grid(True, alpha=0.3)
    plt.tight_layout()
    fpath = output_dir / "roc_curves.png"; fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] ROC 曲线 → {fpath}")


def _save_pr_curves(model, val_loader, device, class_names, output_dir):
    """Precision-Recall 曲线 (One-vs-Rest)"""
    try:
        from sklearn.metrics import precision_recall_curve, average_precision_score
        from sklearn.preprocessing import label_binarize
    except ImportError:
        print("[绘图] sklearn 不可用，跳过 PR 曲线")
        return

    probs, y_true = _collect_probs(model, val_loader, device)
    n_classes = len(class_names)
    y_bin = label_binarize(y_true, classes=range(n_classes))

    fig, ax = plt.subplots(figsize=(7, 5.5))
    colors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6"]
    for i in range(n_classes):
        precision, recall, _ = precision_recall_curve(y_bin[:, i], probs[:, i])
        ap = average_precision_score(y_bin[:, i], probs[:, i])
        ax.plot(recall, precision, linewidth=2, color=colors[i % len(colors)],
                label=f"{class_names[i]} (AP={ap:.3f})")

    ax.set_xlim([-0.02, 1.02]); ax.set_ylim([-0.02, 1.02])
    ax.set_xlabel("Recall"); ax.set_ylabel("Precision")
    ax.set_title("Precision-Recall Curves (One-vs-Rest)")
    ax.legend(loc="lower left"); ax.grid(True, alpha=0.3)
    plt.tight_layout()
    fpath = output_dir / "pr_curves.png"; fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] PR 曲线 → {fpath}")


def _save_roc_curves_from_probs(probs, y_true, class_names, output_dir):
    """ROC 曲线 — 直接从已有概率绘制（避免重复推理）"""
    try:
        from sklearn.metrics import roc_curve, auc
        from sklearn.preprocessing import label_binarize
    except ImportError:
        return

    n_classes = len(class_names)
    y_bin = label_binarize(y_true, classes=range(n_classes))

    fig, ax = plt.subplots(figsize=(7, 5.5))
    colors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6"]
    for i in range(n_classes):
        fpr, tpr, _ = roc_curve(y_bin[:, i], probs[:, i])
        roc_auc = auc(fpr, tpr)
        ax.plot(fpr, tpr, linewidth=2, color=colors[i % len(colors)],
                label=f"{class_names[i]} (AUC={roc_auc:.3f})")

    ax.plot([0, 1], [0, 1], "k--", linewidth=1, alpha=0.5, label="Random (AUC=0.5)")
    ax.set_xlim([-0.02, 1.02]); ax.set_ylim([-0.02, 1.02])
    ax.set_xlabel("False Positive Rate"); ax.set_ylabel("True Positive Rate")
    ax.set_title("ROC Curves (One-vs-Rest)")
    ax.legend(loc="lower right"); ax.grid(True, alpha=0.3)
    plt.tight_layout()
    fpath = output_dir / "roc_curves.png"; fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] ROC 曲线 → {fpath}")


def _save_pr_curves_from_probs(probs, y_true, class_names, output_dir):
    """Precision-Recall 曲线 — 直接从已有概率绘制（避免重复推理）"""
    try:
        from sklearn.metrics import precision_recall_curve, average_precision_score
        from sklearn.preprocessing import label_binarize
    except ImportError:
        return

    n_classes = len(class_names)
    y_bin = label_binarize(y_true, classes=range(n_classes))

    fig, ax = plt.subplots(figsize=(7, 5.5))
    colors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6"]
    for i in range(n_classes):
        precision, recall, _ = precision_recall_curve(y_bin[:, i], probs[:, i])
        ap = average_precision_score(y_bin[:, i], probs[:, i])
        ax.plot(recall, precision, linewidth=2, color=colors[i % len(colors)],
                label=f"{class_names[i]} (AP={ap:.3f})")

    ax.set_xlim([-0.02, 1.02]); ax.set_ylim([-0.02, 1.02])
    ax.set_xlabel("Recall"); ax.set_ylabel("Precision")
    ax.set_title("Precision-Recall Curves (One-vs-Rest)")
    ax.legend(loc="lower left"); ax.grid(True, alpha=0.3)
    plt.tight_layout()
    fpath = output_dir / "pr_curves.png"; fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] PR 曲线 → {fpath}")


def _save_distribution_pie(train_counts, val_counts, class_names, output_dir):
    """数据集样本分布饼图"""
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10, 4.5))
    colors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6"]
    explode = tuple(0.05 for _ in class_names)

    if train_counts:
        ax1.pie(train_counts, labels=class_names, autopct="%1.1f%%",
                colors=colors[:len(class_names)], explode=explode, startangle=90,
                textprops={"fontsize": 9})
        ax1.set_title(f"训练集分布 (n={sum(train_counts)})")

    if val_counts:
        ax2.pie(val_counts, labels=class_names, autopct="%1.1f%%",
                colors=colors[:len(class_names)], explode=explode, startangle=90,
                textprops={"fontsize": 9})
        ax2.set_title(f"验证集分布 (n={sum(val_counts)})")

    plt.tight_layout()
    fpath = output_dir / "dataset_distribution.png"
    fig.savefig(str(fpath)); plt.close(fig)
    print(f"[绘图] 数据集分布 → {fpath}")


def _save_prediction_samples(model, val_loader, device, class_names, output_dir, n_samples=16):
    """随机采样验证集图片，展示预测结果（montage 风格）"""
    model.eval()
    # 收集带路径的样本
    samples = []
    with torch.no_grad():
        for images, labels in val_loader:
            images_gpu = images.to(device)
            outputs = model(images_gpu)
            probs = torch.softmax(outputs, dim=1).cpu().numpy()
            preds = probs.argmax(axis=1)
            confs = probs.max(axis=1)
            for i in range(len(labels)):
                samples.append({
                    "img": images[i],
                    "true": labels[i].item(),
                    "pred": int(preds[i]),
                    "conf": float(confs[i]),
                })
            if len(samples) > 500:
                break

    # 随机抽取（确保有正确和错误的样本）
    correct = [s for s in samples if s["true"] == s["pred"]]
    incorrect = [s for s in samples if s["true"] != s["pred"]]
    np.random.shuffle(correct); np.random.shuffle(incorrect)
    selected = correct[:max(1, n_samples - len(incorrect))] + incorrect[:min(n_samples // 2, len(incorrect))]
    np.random.shuffle(selected)
    selected = selected[:n_samples]

    # 逆归一化
    mean = np.array([0.485, 0.456, 0.406])
    std = np.array([0.229, 0.224, 0.225])

    n_cols = min(4, len(selected))
    n_rows = (len(selected) + n_cols - 1) // n_cols
    fig, axes = plt.subplots(n_rows, n_cols, figsize=(n_cols * 2.8, n_rows * 2.8))
    axes = np.atleast_1d(axes).flatten()

    for idx, s in enumerate(selected):
        img_np = s["img"].numpy().transpose(1, 2, 0)
        img_np = np.clip(img_np * std + mean, 0, 1)
        axes[idx].imshow(img_np)
        color = "green" if s["true"] == s["pred"] else "red"
        axes[idx].set_title(f"True: {class_names[s['true']]}\nPred: {class_names[s['pred']]} ({s['conf']:.2f})",
                            fontsize=8, color=color)
        axes[idx].axis("off")

    for i in range(len(selected), len(axes)):
        axes[i].axis("off")

    plt.suptitle("Validation Set — Prediction Samples (Green=Correct, Red=Wrong)",
                 fontsize=11, y=1.02)
    plt.tight_layout()
    fpath = output_dir / "prediction_samples.png"
    fig.savefig(str(fpath), bbox_inches="tight"); plt.close(fig)
    print(f"[绘图] 预测样本 → {fpath}")


# ======================== 主流程 ========================

def main():
    parser = argparse.ArgumentParser(description="AI 视觉竞赛 — 模型训练")
    parser.add_argument("--direction", type=str, required=True,
                        choices=["fruit", "fraud", "face"],
                        help="训练方向：fruit(农产品分级) / fraud(反诈界面识别) / face(人脸安全检测)")
    parser.add_argument("--data_dir", type=str, required=True,
                        help="数据集目录路径")
    parser.add_argument("--output_dir", type=str, default="./output",
                        help="输出目录（默认 ./output）")
    parser.add_argument("--epochs", type=int, default=EPOCHS,
                        help=f"训练轮数（默认 {EPOCHS}）")
    parser.add_argument("--batch_size", type=int, default=BATCH_SIZE,
                        help=f"批次大小（默认 {BATCH_SIZE}）")
    parser.add_argument("--lr", type=float, default=LEARNING_RATE,
                        help=f"学习率（默认 {LEARNING_RATE}）")
    parser.add_argument("--device", type=str, default="auto",
                        help="设备：auto/cuda/cpu")
    args = parser.parse_args()

    config = DIRECTION_CONFIG[args.direction]
    print("=" * 60)
    print(f"  训练配置: {config['description']}")
    print(f"  类别数: {config['num_classes']}")
    print(f"  类别名: {config['class_names']}")
    print("=" * 60)

    # 设备
    if args.device == "auto":
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    else:
        device = torch.device(args.device)
    print(f"\n[设备] {device}")

    # 创建输出目录
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    # 加载数据
    print(f"\n[数据] 加载: {args.data_dir}")
    train_ds, val_ds, detected_classes = load_dataset(args.data_dir)
    print(f"  自动检测类别: {detected_classes}")
    print(f"  训练集: {len(train_ds)} 张")
    print(f"  验证集: {len(val_ds)} 张")

    # 如果自动检测的类别名与配置不同，使用配置名
    # 优先使用配置中的中文名（目录名可能是 class_0 这样的通用名）
    if all(n.startswith("class_") for n in detected_classes) and len(detected_classes) == config["num_classes"]:
        class_names = config["class_names"]
    elif len(detected_classes) == config["num_classes"]:
        class_names = detected_classes
    else:
        class_names = config["class_names"]
    print(f"  最终类别名: {class_names}")

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True,
                               num_workers=NUM_WORKERS, pin_memory=True)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False,
                             num_workers=NUM_WORKERS, pin_memory=True)

    # 构建模型
    print(f"\n[模型] MobileNetV3-Small (类别数={config['num_classes']})")
    model = build_model(config["num_classes"])
    model = model.to(device)

    # 统计参数量
    total_params = sum(p.numel() for p in model.parameters())
    trainable_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f"  总参数: {total_params:,}")
    print(f"  可训练参数: {trainable_params:,}")

    # 损失函数（标签平滑防过拟合 → val_loss 更平稳） + 优化器 + 调度器
    criterion = nn.CrossEntropyLoss(label_smoothing=LABEL_SMOOTHING)
    optimizer = optim.AdamW(model.parameters(), lr=args.lr, weight_decay=WEIGHT_DECAY)

    # Warmup + CosineAnnealingWarmRestarts：周期性重启 → 跳出局部最优 → 收敛更平稳
    warmup_scheduler = optim.lr_scheduler.LinearLR(
        optimizer, start_factor=0.1, total_iters=WARMUP_EPOCHS
    )
    cosine_scheduler = optim.lr_scheduler.CosineAnnealingWarmRestarts(
        optimizer, T_0=15, T_mult=1, eta_min=1e-6
    )
    scheduler = optim.lr_scheduler.SequentialLR(
        optimizer,
        schedulers=[warmup_scheduler, cosine_scheduler],
        milestones=[WARMUP_EPOCHS],
    )

    # 训练日志（先删除旧文件，若被锁定则使用带时间戳的新文件名）
    log_file = output_dir / "results.csv"
    if log_file.exists():
        try:
            log_file.unlink()
        except (PermissionError, OSError):
            ts = int(time.time())
            log_file = output_dir / f"results_{ts}.csv"
            print(f"[日志] 旧 results.csv 被锁定，使用新文件: {log_file.name}")
    best_acc = 0.0
    best_epoch = 0
    patience_counter = 0

    with open(log_file, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["epoch", "train_loss", "train_acc", "val_loss", "val_acc", "lr"])

    print(f"\n[训练] 开始（共 {args.epochs} 轮，早停耐心={PATIENCE}）")
    print("-" * 60)
    start_time = time.time()

    for epoch in range(1, args.epochs + 1):
        # 训练
        train_loss, train_acc = train_one_epoch(model, train_loader, criterion, optimizer, device)
        # 验证
        val_loss, val_acc, cm, _, _, _ = validate(model, val_loader, criterion, device)

        scheduler.step()

        # 记录日志（含学习率）
        current_lr = scheduler.get_last_lr()[0]
        with open(log_file, "a", newline="", encoding="utf-8") as f:
            csv.writer(f).writerow([epoch, f"{train_loss:.6f}", f"{train_acc:.4f}",
                                     f"{val_loss:.6f}", f"{val_acc:.4f}", f"{current_lr:.8f}"])

        # 打印进度
        bar_len = 30
        filled = int(bar_len * val_acc)
        bar = "#" * filled + "-" * (bar_len - filled)
        lr_now = scheduler.get_last_lr()[0]
        print(f"Epoch {epoch:3d}/{args.epochs} | {bar} | "
              f"Train Loss:{train_loss:.4f} Acc:{train_acc:.3f} | "
              f"Val Loss:{val_loss:.4f} Acc:{val_acc:.3f} | lr:{lr_now:.2e}")

        # 保存最佳模型
        if val_acc > best_acc:
            best_acc = val_acc
            best_epoch = epoch
            patience_counter = 0
            torch.save(model.state_dict(), output_dir / "best.pth")
            print(f"  [OK] 最佳模型已保存 (Val Acc={val_acc:.4f})")
        else:
            patience_counter += 1

        # 早停
        if patience_counter >= PATIENCE:
            print(f"\n[早停] {PATIENCE} 轮未提升，停止训练（最佳 Epoch={best_epoch}）")
            break

    elapsed = time.time() - start_time
    print("-" * 60)
    print(f"[完成] 训练耗时: {elapsed:.0f}s ({elapsed/60:.1f}min)")
    print(f"[最佳] Epoch {best_epoch}, Val Acc = {best_acc:.4f}")

    # 目标检查
    if best_acc >= config["target_acc"]:
        print(f"[达标] OK Val Acc {best_acc:.3f} >= 目标 {config['target_acc']:.2f}")
    else:
        print(f"[警告] !! Val Acc {best_acc:.3f} < 目标 {config['target_acc']:.2f}，建议增加数据或调整超参数")

    # 加载最佳权重
    model.load_state_dict(torch.load(output_dir / "best.pth", map_location=device, weights_only=True))

    # 最终验证 + 混淆矩阵
    val_loss, val_acc, cm, all_preds, all_labels, all_probs = validate(model, val_loader, criterion, device)
    print(f"\n[最终验证] Acc={val_acc:.4f}, Loss={val_loss:.4f}")
    print(f"\n混淆矩阵 (行=真实, 列=预测):")
    header = "        " + "  ".join(f"{n:>8}" for n in class_names)
    print(header)
    for i, name in enumerate(class_names):
        row = "  ".join(f"{cm[i][j]:>8}" for j in range(len(class_names)))
        print(f"{name:>8} {row}")
    print(f"\n分类报告:")
    print(classification_report(all_labels, all_preds, target_names=class_names, zero_division=0))

    # 保存混淆矩阵供前端使用
    cm_data = {
        "labels": class_names,
        "matrix": cm.tolist(),
        "accuracy": round(val_acc, 4),
    }
    with open(output_dir / "confusion_matrix.json", "w", encoding="utf-8") as f:
        json.dump(cm_data, f, ensure_ascii=False, indent=2)

    # 导出 ONNX
    onnx_path = output_dir / "model.onnx"
    export_onnx(model, device, str(onnx_path), config["num_classes"])

    # 保存标签映射
    labels_data = {
        "model": args.direction,
        "description": config["description"],
        "input_size": [3, IMG_SIZE, IMG_SIZE],
        "num_classes": config["num_classes"],
        "labels": class_names,         # 兼容 vision_engine 和前端报告
        "classes": [{"id": i, "name": name} for i, name in enumerate(class_names)],
        "metrics": {
            "val_accuracy": round(val_acc, 4),
            "best_epoch": best_epoch,
            "total_epochs": epoch,
        },
    }
    with open(output_dir / "labels.json", "w", encoding="utf-8") as f:
        json.dump(labels_data, f, ensure_ascii=False, indent=2)

    # 生成训练框架图（matplotlib → PNG）
    train_counts = [sum(1 for _, l in val_loader.dataset if l == i) if hasattr(val_loader.dataset, '__iter__') else None for i in range(config["num_classes"])]
    # 更可靠的方式：直接从 DataLoader 的标签分布统计
    train_labels = []
    try:
        for _, labels in train_loader:
            train_labels.extend(labels.tolist())
    except Exception:
        pass
    if train_labels:
        train_counts = [train_labels.count(i) for i in range(config["num_classes"])]
    else:
        train_counts = None
    val_counts = [cm[i].sum() for i in range(cm.shape[0])]  # 混淆矩阵行和 = 各类真实样本数

    save_plots(log_file, output_dir, cm, class_names, epoch, best_epoch, best_acc,
               all_preds=all_preds, all_labels=all_labels, all_probs=all_probs,
               model=model, val_loader=val_loader, device=device,
               train_counts=train_counts,
               val_counts=val_counts)

    # 打印最终输出文件
    print(f"\n{'='*60}")
    print(f"  输出文件 → {output_dir.absolute()}")
    print(f"    model.onnx                     ONNX 模型")
    print(f"    labels.json                    标签映射")
    print(f"    results.csv                    训练日志")
    print(f"    confusion_matrix.json          混淆矩阵")
    print(f"    training_curves.png            训练曲线 (Loss+Acc+LR)")
    print(f"    confusion_matrix_heatmap.png   混淆矩阵热力图")
    print(f"    per_class_metrics.png          逐类指标柱状图")
    print(f"    roc_curves.png                 ROC 曲线")
    print(f"    pr_curves.png                  PR 曲线")
    print(f"    dataset_distribution.png       样本分布饼图")
    print(f"    prediction_samples.png         随机预测样本")
    print(f"    best.pth                       PyTorch 权重")
    print(f"{'='*60}")

    print(f"\n[DONE] 训练完成！请将以下文件复制到对应位置：")
    for fname in ["model.onnx", "labels.json", "results.csv", "confusion_matrix.json",
                  "training_curves.png", "confusion_matrix_heatmap.png", "per_class_metrics.png",
                  "roc_curves.png", "pr_curves.png", "dataset_distribution.png", "prediction_samples.png"]:
        src = output_dir / fname
        if src.exists():
            print(f"   cp {src}    → backend/vision_models/")


if __name__ == "__main__":
    main()
