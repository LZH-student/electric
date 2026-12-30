# AI 行为识别服务（可选）

后端 `backend` 已内置 `AiStreamSimulator`，**零依赖即可模拟 AI 违章识别并推送 WebSocket**。
本目录提供 Python 侧的独立 AI 服务骨架，便于后续替换为真实 YOLO/OpenCV 模型：

- 定时拉取平台在线摄像头，生成违章检测结果并调用 `POST /api/ai/detections`
- 提供 `POST /detect` 接口接收图片检测（`detect_image` 中预留 YOLO 接入点）
- 自定义检测框使用归一化坐标 `x / y / w / h`（0~1），前端按百分比叠加到视频画面

## 接口

- `POST /analyze`：供后端 `VideoAnalysisService` 调用（`ai.remote.enabled=true`）
  请求 `{ "cameraId": 1, "demoViolation": "未佩戴安全帽", "imageBase64": "<JPEG base64>" }`
  返回 `{ "detections": [ { "violationType": "未佩戴安全帽", "confidence": 0.92, "boxes": [ { "x":0.13,"y":0.36,"w":0.19,"h":0.35,"label":"未佩戴安全帽","confidence":0.92 } ] } ] }`
  未安装模型时按 `demoViolation` 返回模拟检测框；实现 `detect_image()` 接入 YOLO 后返回真实识别结果
- `POST /detect`：上传图片检测并主动推送到后端 `/api/ai/detections`
- `GET /health`：健康检查

## 启动

```bash
cd ai-service
pip install -r requirements.txt
set BACKEND_URL=http://localhost:8080
uvicorn app:app --host 0.0.0.0 --port 8000
```

> 使用本服务时：后端 `application.yml` 中设置 `simulator.enabled: false` 与 `ai.remote.enabled: true`。
