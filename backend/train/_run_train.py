"""训练启动脚本 - 支持 Windows spawn multiprocessing"""
import sys
import os
import traceback

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.environ['PYTHONUNBUFFERED'] = '1'

    sys.argv = ['train_model.py', '--direction', 'face', '--data_dir', './dataset_face', '--output_dir', './output_face_v3']

    try:
        from train_model import main
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
