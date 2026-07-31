import { useState, useEffect, useCallback } from 'react';

export interface CameraDevice {
  deviceId: string;
  label: string;
  groupId: string;
}

export function useCameraDevices() {
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [enumerateError, setEnumerateError] = useState<string | null>(null);

  const enumerate = useCallback(async () => {
    try {
      // 先请求一次摄像头权限，确保 enumerateDevices 能拿到标签
      let permissionGranted = false;
      try {
        const temp = await navigator.mediaDevices.getUserMedia({ video: true });
        temp.getTracks().forEach(t => t.stop());
        permissionGranted = true;
      } catch {
        // 权限被拒，仍可枚举但无标签
      }

      const all = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = all
        .filter(d => d.kind === 'videoinput')
        .map(d => ({
          deviceId: d.deviceId,
          label: d.label || `摄像头 ${all.filter(x => x.kind === 'videoinput').indexOf(d) + 1}`,
          groupId: d.groupId,
        }));

      setDevices(videoDevices);
      setEnumerateError(null);

      // 注意：不自动选中第一个设备。selectedDeviceId 为空表示使用系统默认摄像头，
      // 避免在未运行时强制打开 OBS 虚拟摄像头等黑屏设备。

      return videoDevices;
    } catch (e: any) {
      setEnumerateError(e.message || '无法枚举摄像头设备');
      return [];
    }
  }, []);

  useEffect(() => {
    enumerate();
    // 监听设备变化（如插拔摄像头）
    navigator.mediaDevices.addEventListener('devicechange', enumerate);
    return () => navigator.mediaDevices.removeEventListener('devicechange', enumerate);
  }, [enumerate]);

  return {
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    enumerateError,
    refresh: enumerate,
  };
}
