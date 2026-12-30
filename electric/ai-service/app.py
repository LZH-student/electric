"""
电力施工现场 AI 安全监管平台 —— AI 行为识别服务（可选组件）

两种运行模式：
1. mock 模式（默认，无需 GPU / 模型）：定时抓取平台在线摄像头，随机生成违章检测结果并推送到后端
   POST {BACKEND_URL}/api/ai/detections
2. 真实模型模式：安装 ultralytics + opencv-python 后，在 detect_image() 中接入 YOLO 模型，
   把识别到的目标类别映射为平台违章类型（如 no_helmet -> 未佩戴安全帽）。

启动：
    pip install -r requirements.txt
    set BACKEND_URL=http://localhost:8080
    uvicorn app:app --host 0.0.0.0 --port 8000
"""
import asyncio
import base64
import os
import random
import time
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, File, UploadFile
from pydantic import BaseModel

BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:8080").rstrip("/")
MOCK_ENABLED = os.getenv("MOCK_ENABLED", "true").lower() == "true"
MOCK_INTERVAL = float(os.getenv("MOCK_INTERVAL", "9"))

VIOLATION_TYPES = [
    "未佩戴安全帽", "未穿反光衣", "未系安全带", "靠近带电区域",
    "违规吸烟", "作业中使用手机", "明火作业", "未设置安全围栏", "违规攀爬脚手架",
]

# 真实模型类别 -> 平台违章类型映射示例
CLASS_MAPPING = {
    "no_helmet": "未佩戴安全帽",
    "no_vest": "未穿反光衣",
    "no_harness": "未系安全带",
    "smoke": "违规吸烟",
    "phone": "使用手机",
    "fire": "明火作业",
}

_task = None


def build_mock_detection(camera_id: int) -> dict:
    """构造一条符合后端 /api/ai/detections 接口格式的模拟检测结果"""
    violation = random.choice(VIOLATION_TYPES)
    confidence = round(random.uniform(0.78, 0.97), 2)
    w = round(random.uniform(0.10, 0.20), 2)
    h = round(random.uniform(0.22, 0.38), 2)
    x = round(random.uniform(0.10, 0.76 - w), 2)
    y = round(random.uniform(0.18, 0.56 - h), 2)
    return {
        "cameraId": camera_id,
        "violationType": violation,
        "confidence": confidence,
        "boxes": [
            {"label": violation, "confidence": confidence, "x": x, "y": y, "w": w, "h": h}
        ],
    }


def detect_image(image_bytes: bytes) -> list[dict]:
    """
    真实 AI 识别入口（骨架）。
    接入 YOLO 示例：
        from ultralytics import YOLO
        model = YOLO("models/safety.pt")
        results = model(image_bytes)
        ... 将 boxes.xywhn 归一化坐标与类别映射成 DetectionBox 列表返回
    当前未加载模型时返回空列表，调用方可回退到模拟结果。
    """
    return []


async def mock_loop():
    async with httpx.AsyncClient(timeout=10) as client:
        while True:
            try:
                resp = await client.get(f"{BACKEND_URL}/api/cameras", params={"online": 1})
                cameras = (resp.json() or {}).get("data") or []
                if cameras:
                    camera = random.choice(cameras)
                    payload = build_mock_detection(int(camera["id"]))
                    await client.post(f"{BACKEND_URL}/api/ai/detections", json=payload)
            except Exception as exc:  # noqa: BLE001
                print(f"[ai-service] mock loop error: {exc}")
            await asyncio.sleep(MOCK_INTERVAL)


@asynccontextmanager
async def lifespan(_: FastAPI):
    global _task
    if MOCK_ENABLED:
        _task = asyncio.create_task(mock_loop())
    yield
    if _task:
        _task.cancel()


app = FastAPI(title="电力施工现场 AI 行为识别服务", version="1.0.0", lifespan=lifespan)


@app.get("/health")
async def health():
    return {"status": "UP", "mock": MOCK_ENABLED, "backend": BACKEND_URL, "timestamp": time.time()}


@app.post("/detect")
async def detect(camera_id: int, file: UploadFile = File(...)):
    """接收抓拍图片，执行违章检测并推送至监管平台"""
    image_bytes = await file.read()
    boxes = detect_image(image_bytes)
    if not boxes:
        payload = build_mock_detection(camera_id)
    else:
        violation = CLASS_MAPPING.get(boxes[0].get("label", ""), "未佩戴安全帽")
        payload = {
            "cameraId": camera_id,
            "violationType": violation,
            "confidence": boxes[0].get("confidence", 0.9),
            "boxes": boxes,
        }
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.post(f"{BACKEND_URL}/api/ai/detections", json=payload)
        resp.raise_for_status()
        return {"pushed": payload, "result": resp.json()}


class AnalyzeRequest(BaseModel):
    cameraId: int | None = None
    demoViolation: str | None = None
    imageBase64: str = ""


@app.post("/analyze")
async def analyze(req: AnalyzeRequest):
    """
    后端拉流抽帧后调用（ai.remote.enabled=true 时）：
    请求 {cameraId, demoViolation, imageBase64}，返回 {detections:[{violationType, confidence, boxes:[...]}]}
    """
    image_bytes = base64.b64decode(req.imageBase64) if req.imageBase64 else b""
    boxes = detect_image(image_bytes) if image_bytes else []
    if boxes:
        top = boxes[0]
        violation = CLASS_MAPPING.get(top.get("label", ""), req.demoViolation or "未佩戴安全帽")
        return {
            "detections": [
                {"violationType": violation, "confidence": top.get("confidence", 0.9), "boxes": boxes}
            ]
        }
    # 未安装真实模型时：按后端下发的演示违章类型返回模拟检测框，保证演示链路可用
    if req.demoViolation:
        confidence = round(random.uniform(0.88, 0.97), 2)
        if "反光衣" in req.demoViolation:
            box = {"x": 0.135, "y": 0.425, "w": 0.19, "h": 0.215}
        else:
            box = {"x": 0.13, "y": 0.365, "w": 0.19, "h": 0.35}
        box.update({"label": req.demoViolation, "confidence": confidence})
        return {
            "detections": [
                {"violationType": req.demoViolation, "confidence": confidence, "boxes": [box]}
            ]
        }
    return {"detections": []}
