"""导出 ONNX 模型 + labels.json（从训练好的 best.pth）"""
import os
import sys
import json
import torch
import torch.nn as nn

# 修复 Windows GBK 编码问题
sys.stdout.reconfigure(encoding='utf-8')

MODEL_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_DIR = os.path.join(MODEL_DIR, "output")

def build_model(num_classes: int) -> nn.Module:
    """MobileNetV3-Small（与训练脚本一致，使用 timm）"""
    import timm
    model = timm.create_model("mobilenetv3_small_100", pretrained=False, num_classes=num_classes)
    return model

def main():
    device = torch.device("cpu")
    num_classes = 2
    class_names = ["normal", "suspicious"]
    img_size = 224

    # 加载训练好的权重
    best_pth = os.path.join(OUTPUT_DIR, "best.pth")
    if not os.path.exists(best_pth):
        print(f"[ERROR] best.pth not found at {best_pth}")
        sys.exit(1)

    model = build_model(num_classes)
    model.load_state_dict(torch.load(best_pth, map_location=device, weights_only=True))
    model.eval()
    print(f"[OK] Model loaded from {best_pth}")

    # 导出 ONNX
    onnx_path = os.path.join(OUTPUT_DIR, "model.onnx")
    dummy_input = torch.randn(1, 3, img_size, img_size)
    torch.onnx.export(
        model, dummy_input, onnx_path,
        input_names=["input"],
        output_names=["output"],
        dynamic_axes={"input": {0: "batch"}, "output": {0: "batch"}},
        opset_version=17,
        export_params=True,
    )
    print(f"[OK] ONNX exported to {onnx_path}")

    # 保存 labels.json
    labels_path = os.path.join(OUTPUT_DIR, "labels.json")
    labels_data = {
        "model": "fraud",
        "description": "反诈界面识别 - 真假银行界面二分类",
        "input_size": [3, img_size, img_size],
        "num_classes": num_classes,
        "classes": [{"id": i, "name": name} for i, name in enumerate(class_names)],
        "labels": ["正常界面", "可疑界面"],
    }
    with open(labels_path, "w", encoding="utf-8") as f:
        json.dump(labels_data, f, ensure_ascii=False, indent=2)
    print(f"[OK] labels.json saved to {labels_path}")

    # 验证 ONNX
    try:
        import onnxruntime as ort
        session = ort.InferenceSession(onnx_path, providers=["CPUExecutionProvider"])
        inp_name = session.get_inputs()[0].name
        out_name = session.get_outputs()[0].name
        outputs = session.run([out_name], {inp_name: dummy_input.numpy()})
        probs = torch.softmax(torch.tensor(outputs[0]), dim=1)
        pred_class = int(torch.argmax(probs, dim=1)[0])
        pred_conf = float(probs[0, pred_class])
        print(f"[VERIFY] ONNX inference OK - class={pred_class}, conf={pred_conf:.4f}")
    except Exception as e:
        print(f"[WARN] ONNX verify failed: {e}")

    print("\n[DONE] Export complete. Copy these files to backend/vision_models/:")
    print(f"  {onnx_path}")
    print(f"  {labels_path}")
    print(f"  {os.path.join(OUTPUT_DIR, 'results.csv')}")
    print(f"  {os.path.join(OUTPUT_DIR, 'confusion_matrix.json')}")

if __name__ == "__main__":
    main()
