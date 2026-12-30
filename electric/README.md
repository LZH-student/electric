# 电力施工现场 AI 安全监管平台

面向电力工程施工现场的安全监管平台，覆盖 **现场视频流接入 → AI 违章行为识别 → 告警工单闭环 → 监管大屏展示** 全链路，前后端分离，开箱即用（内置 H2 文件库、摄像头与近 7 天历史数据、AI 模拟识别器）。

## 一、功能模块

| 所属模块 | 功能 | 说明 |
| --- | --- | --- |
| 现场视频流接入 `video` | 摄像头台账与拉流抽帧 | 摄像头台账管理（新增/编辑/删除/上下线/心跳），登记 RTSP 地址与 HTTP/HLS 预览流；未接入真实流时展示 AI 模拟画面；支持 HLS（hls.js）与 MP4 播放 |
| 违章行为识别 `recognition` | AI 违章行为识别 | 后端 `AiStreamSimulator` 定时从在线摄像头生成违章检测（类型、置信度、归一化检测框）；支持外部 AI 服务调用 `POST /api/ai/detections` 推送真实识别结果；前端可一键「模拟违章事件」 |
| 告警工单闭环 `alert` | 违章告警中心 | 告警自动入库、分页筛选（类型/状态/区域/关键字）、详情弹窗叠加 AI 检测框、关联工单与流转记录 |
| 告警工单闭环 `alert` | 告警工单闭环 | AI 告警自动生成工单；状态机 `PENDING 待处理 → PROCESSING 整改中 → REVIEWING 待审核 → CLOSED 已闭环`，支持驳回回退、全过程日志留痕、工单详情处置 |
| 告警工单闭环 `alert` | 实时 WebSocket 推送 | 端点 `/ws/alerts`，AI 告警、工单状态变更即时广播，大屏/告警/工单页自动刷新，断线自动重连 |
| 监管数据大屏 `dashboard` | 监管大屏 | KPI 指标卡（在线摄像头、今日告警、待处理/整改中/待审核/已闭环、闭环率）、违章类型分布、施工区域告警排行、近 7 日趋势、工单闭环状态、视频巡查墙（叠加 AI 检测框）、实时告警滚动列表、最新告警列表 |
| 登录鉴权 `auth` | 登录鉴权 | JWT（HS256）+ Spring Security 无状态认证，预置平台管理员/建设单位/施工项目部/监理/安监/班组六类角色账号 |
| 告警工单闭环 `alert` | 人员档案库 | 班组管理与作业人员档案（工种、特种作业证书、到期提醒、入场/退场登记），支撑违章到人、责任到班组 |
| 违章行为识别 `recognition` | 违章规则库 | 违章类型、告警级别、置信度阈值、适用区域/作业类型/班次配置，支持启停与阈值调整 |
| 违章行为识别 `recognition` | 安全知识库 | 安规条文、事故案例、整改标准、历史复盘文档管理，作为 AI 辅助决策（RAG）知识底座 |
| 违章行为识别 `recognition` | AI 辅助决策 | 风险研判、整改建议、班前安全交底、智能问答（知识库检索 + 可选 DeepSeek/通义兼容大模型）、建议采纳/修改/驳回留痕；告警详情支持 AI 二次研判与真实/误报确认 |

## 二、技术栈

- **后端** `backend/`：Spring Boot 3.3.5、Java 17、MyBatis-Plus 3.5.7、Spring WebSocket、H2（默认，MySQL 兼容模式）/ MySQL 8、Maven
- **前端** `frontend/`：Vue 3、Vite 5、Vue Router、ECharts 5、hls.js，深色科技风大屏（无 UI 框架依赖）
- **AI 服务（可选）** `ai-service/`：Python FastAPI + httpx（模拟推送 / YOLO 接入骨架）
- **数据库**：默认 H2 文件库 `backend/data/electric_safety`（免安装）；MySQL 脚本见 `docs/sql/mysql.sql`

## 三、目录结构

```
electric/
├── backend/                          # Spring Boot 后端（按业务模块组织）
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/power/safety/
│       │   ├── ElectricSafetyApplication.java
│       │   ├── common/               # 公共响应、异常、分页、公共配置与演示数据初始化
│       │   │   ├── ApiResponse.java / PageResult.java / BizException.java
│       │   │   ├── GlobalExceptionHandler.java
│       │   │   └── config/           # Jackson / MyBatis-Plus / CORS / 模块静态资源映射 / DataInitializer
│       │   └── modules/              # 五个业务模块，各自拥有 controller/service/entity/mapper/util/config
│       │       ├── auth/             # 登录鉴权：AuthController / AuthService / AppUser / JwtUtil / SecurityConfig
│       │       ├── dashboard/        # 监管大屏：DashboardController / DashboardService / DashboardProperties / DashboardTimeUtil
│       │       ├── video/            # 现场视频流接入：CameraController / CameraService / VideoPullService / VideoFrameGrabber / SnapshotService
│       │       ├── recognition/      # 违章行为识别：AiController / VideoAnalysisService / AiStreamSimulator / ViolationRule / Knowledge / AiAdvisor
│       │       └── alert/            # 告警工单闭环：AlertController / WorkOrderController / AlertService / WorkOrderService / WebSocket / 人员班组
│       ├── main/resources/
│       │   ├── application.yml       # 默认 H2 配置 + 视频拉流 + AI 配置
│       │   ├── application-mysql.yml # MySQL 配置
│       │   ├── db/schema.sql         # 数据库建表脚本
│       │   ├── static/               # 前端构建产物（单端口部署）
│       │   └── modules/{auth,dashboard,video,recognition,alert}/static/   # 各模块静态资源
│       └── test/java/com/power/safety/modules/   # 各模块单元测试（auth/dashboard/video/recognition/alert）
├── frontend/                         # Vue 3 前端（典型结构 + 模块化子目录）
│   ├── src/api/modules/              # 各模块接口（auth/dashboard/video/recognition/alert）
│   ├── src/views/auth/               # 登录界面
│   ├── src/views/dashboard/          # 监管数据大屏
│   ├── src/views/video/              # 现场视频流接入
│   ├── src/views/recognition/        # 违章规则 / 安全知识库 / AI 辅助决策
│   ├── src/views/alert/              # 违章告警 / 工单闭环 / 人员档案
│   ├── src/components/video/         # CameraPreview（实时快照/抓拍图/HTTP-FLV/HLS + AI 框）
│   ├── src/router/modules/           # 各模块路由
│   ├── src/store/auth.js             # 登录态状态管理
│   ├── src/utils/constants.js        # 字典常量与格式化工具
│   └── src/utils/ws.js               # WebSocket 单例（自动重连）
├── ai-service/                       # Python AI 服务骨架（可选，/analyze 接收抽帧图片）
├── scripts/
│   ├── smoke-test.mjs                # 接口 / WebSocket 冒烟测试（30 项）
│   └── stream/                       # 本地视频文件模拟摄像头：中继、演示视频、推流启停脚本
│       ├── setup-demo.ps1 / .bat     # 下载 FFmpeg、安装中继依赖、生成演示视频
│       ├── make-demo-video.ps1       # 用 FFmpeg 生成"未佩戴安全帽"演示视频
│       ├── relay.js                  # node-media-server：RTMP 接收 + HTTP-FLV 播放
│       ├── start-demo.bat / .ps1     # 一键启动中继 + FFmpeg 推流 cam1/cam2
│       ├── stop-demo.bat / .ps1      # 停止中继与推流
│       └── verify-stream.mjs         # 拉流→抽帧→告警→抓拍图→WebSocket 全链路验证
├── docs/
│   ├── architecture.md               # 模块架构、数据流转与目录说明
│   └── sql/mysql.sql                 # MySQL 建表脚本
├── tools/                            # 本地演示工具（自动下载，已 .gitignore）
└── README.md
```

## 四、快速启动

### 1. 启动后端（默认 H2，无需装数据库）

```bash
cd backend
mvn spring-boot:run
# 或使用已打包的 jar
java -jar target/electric-safety-backend-1.0.0.jar
```

- 后端地址：`http://localhost:8080`
- 浏览器访问 `http://localhost:8080` 进入登录页；预置演示账号：`admin / admin123`（平台管理员），`owner`（建设单位）、`manager`（施工项目部）、`supervisor`（监理单位）、`regulator`（安全监管）、`worker`（班组人员）默认密码均为 `123456`
- 除 `/api/auth/login`、`/api/ai/detections`、静态资源与 `/ws/**` 外，所有接口需携带请求头 `Authorization: Bearer <token>`；`POST /api/ai/detections` 保留匿名访问供边缘设备/外部 AI 服务推送
- AI 辅助决策默认使用本地规则 + 安全知识库检索（无需联网）；如需接入大模型，在 `application.yml` 的 `ai.llm` 中设置 `enabled: true`、`api-url`、`api-key`、`model`（OpenAI 兼容接口）
- H2 控制台：`http://localhost:8080/h2-console`（JDBC URL `jdbc:h2:file:./data/electric_safety;MODE=MySQL;DATABASE_TO_LOWER=TRUE;AUTO_SERVER=TRUE`，用户 `sa`，密码空）
- 首次启动自动建表，初始化 10 路摄像头与近 7 天约 45 条历史告警/工单；随后每 9 秒模拟一次 AI 识别推送
- 没有本机 Maven 时，可直接用 IDEA 打开 `backend/pom.xml` 运行 `ElectricSafetyApplication`，或使用 IDEA 自带 Maven：`<IDEA>/plugins/maven-plugin/lib/maven3/bin/mvn.cmd`

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev        # 开发模式：http://localhost:5173 （/api、/ws 已代理到 8080）
```

**单端口部署（可选）**：`npm run build` 会把前端产物输出到 `backend/src/main/resources/static/`，重新打包/重启后端后，直接访问 `http://localhost:8080` 即可打开平台（使用 Hash 路由，无需额外配置）。

### 3. 切换 MySQL

1. 执行 `docs/sql/mysql.sql` 创建库表；
2. 修改 `backend/src/main/resources/application-mysql.yml` 中的连接账号；
3. 启动参数加 `--spring.profiles.active=mysql`；
4. 首次启动仍会由 `DataInitializer` 自动写入演示数据。

### 4. 启动 Python AI 服务（可选）

```bash
cd ai-service
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000
```

将 `backend/src/main/resources/application.yml` 中 `simulator.enabled` 置为 `false`，由 `ai-service` 定时推送模拟结果或接入真实 YOLO 模型。

## 五、本地视频流模拟摄像头（方案①：本地视频文件模拟摄像头）

无需真实摄像头：**本地 MP4 → FFmpeg 循环推流 → 本地流媒体中继（RTMP / HTTP-FLV）→ 后端拉流 → FFmpeg 抽帧 → AI 分析 → 告警 + 工单 → WebSocket → 大屏刷新 ECharts**。演示视频内置一名未佩戴安全帽的作业人员，可无限循环回放，保证演示时持续触发违章告警。

### 1. 一键启动（推荐顺序）

```bat
:: 1) 首次准备：下载 FFmpeg 到 tools/、安装中继依赖、生成演示视频（本机已执行过可跳过）
scripts\stream\setup-demo.bat

:: 2) 启动流媒体中继 + 2 路 FFmpeg 循环推流（cam1 / cam2，后台运行）
scripts\stream\start-demo.bat

:: 3) 启动后端（新开终端）
cd backend
java -jar target/electric-safety-backend-1.0.0.jar

:: 4) 浏览器访问 http://localhost:8080
::    演示结束后停止推流：
scripts\stream\stop-demo.bat
```

> 若 PowerShell 执行策略禁止运行 `.ps1`，直接使用上面的 `.bat` 包装脚本即可（内部以 `-ExecutionPolicy Bypass` 调用）。
> `setup-demo` 已在本次交付时执行：FFmpeg、中继依赖、演示视频均已就绪，直接运行 `start-demo.bat` 即可。

启动后：
- 中继地址：RTMP 推流 `rtmp://127.0.0.1:1935/live/cam1`、`cam2`；HTTP-FLV 播放 `http://127.0.0.1:8000/live/cam1.flv`、`cam2.flv`
- 后端初始化数据中前两路摄像头（`主变基础作业面`、`构架吊装作业区`）默认开启拉流分析：`pullEnabled=1`，拉流地址指向上述 RTMP，预览流地址指向 HTTP-FLV，演示违章类型分别为 `未佩戴安全帽`、`未穿反光衣`
- 大屏视频墙 / 摄像头预览：`LIVE` 表示真实抽帧画面，`SIM` 表示未接入真实流的模拟画面

### 2. 完整数据流转

```
scripts/stream/demo-videos/demo-site.mp4（1280x720 H.264，16s 循环）
        │  FFmpeg：-re -stream_loop -1 -i demo-site.mp4 -c copy -f flv rtmp://127.0.0.1:1935/live/camN
        ▼
流媒体中继 relay.js（node-media-server 4.4.6）
   ├─ RTMP 接收  :1935（推流端 + 后端拉流端）
   └─ HTTP-FLV  :8000/live/camN.flv（浏览器 mpegts.js 实时播放）
        │  后端 VideoPullService 为 pullEnabled=1 的在线摄像头启动 FFmpeg 拉流进程
        │  FFmpeg -i rtmp://... -vf fps=2,scale=960:-2 -c:v mjpeg -f image2pipe pipe:1
        ▼  按 JPEG 帧边界逐帧回调（约 2 帧/秒）
   ├─ 实时快照：写入 backend/data/snapshots/live/{cameraId}.jpg → GET /api/cameras/{id}/snapshot（前端每秒刷新）
   └─ 每 2.5s 取最新帧交给 VideoAnalysisService.analyze(cameraId, jpeg)
            ├─ 演示模式（默认）：按摄像头配置的 demoViolation 输出违章 + 归一化检测框
            ├─ 远程模式（ai.remote.enabled=true）：POST ai-service /analyze（Base64 帧）解析 YOLO 结果
            ├─ 告警冷却：同一摄像头 11s 内不重复告警
            ├─ 保存告警抓拍图：/snapshots/alerts/AL-时间戳-随机.jpg（snapshotUrl 写入告警）
            └─ AlertService.ingest() → 警报送达数据库 + 自动生成 PENDING 工单 + WebSocket 推送 ALERT/WORKORDER
                    ▼
       大屏/告警页/工单页实时刷新：真实抓拍画面叠加 AI 检测框，ECharts 指标与趋势同步变化
```

### 3. 摄像头如何配置

在「视频接入」页面新增/编辑摄像头时：

| 字段 | 说明 |
| --- | --- |
| RTSP / 拉流地址 | 启用拉流分析后作为 FFmpeg 输入：支持 `rtsp://`、`rtmp://`、`http(s)://...flv` 或**本地视频文件绝对路径**（如 `D:/videos/demo.mp4`，后端自动循环读取，连中继都不需要） |
| HTTP-FLV / HLS 预览流地址 | 摄像头预览弹窗优先播放该地址：`.flv` 用 mpegts.js、`.m3u8` 用 hls.js；播放失败自动回退抽帧快照 / 模拟场景 |
| 服务端拉流抽帧分析 | 开启后后端才会拉流抽帧；关闭则该路仅登记或由模拟器产生告警 |
| 演示识别违章类型 | 本地演示模式输出的违章类型（保证未接入真实模型时也能演示告警） |

启用拉流分析的摄像头由抽帧分析产生告警，内置的随机模拟器只作用于其余未开启拉流的摄像头，避免重复告警。

### 4. 相关配置（`backend/src/main/resources/application.yml`）

```yaml
video:
  enabled: true
  ffmpeg-path: ../tools/ffmpeg/bin/ffmpeg.exe   # 相对 backend 工作目录；也可改为 PATH 中的 ffmpeg
  snapshot-dir: ./data/snapshots
  frame-fps: 2                # 每秒抽帧数
  snapshot-width: 960         # 快照缩放宽度
  analyze-interval-ms: 2500   # 每路送 AI 分析间隔
  alert-cooldown-ms: 11000    # 同一摄像头告警冷却
  sync-interval-ms: 10000     # 拉流任务同步间隔
ai:
  remote:
    enabled: false            # true 时把抽帧发往 ai-service
    fallback-demo: true       # 远程失败/无结果时是否回退演示识别
    analyze-url: http://localhost:8000/analyze
```

### 5. 替换为真实违章视频

- 覆盖 `scripts/stream/demo-videos/demo-site.mp4`（建议 H.264 编码，带/不带 AAC 音频均可，脚本推流时使用 `-an -c copy`），重新执行 `start-demo.bat` 即可循环播放你的视频
- 演示模式的检测框坐标针对内置演示画面预设；换成真实视频后请接入真实模型：`ai-service` 中实现 `detect_image()`（YOLO 安全帽/反光衣/安全带等），后端开启 `ai.remote.enabled=true`，检测框使用归一化坐标 `x/y/w/h`（0~1），即可得到随手移动的真实识别框
- 用真实 RTSP 摄像头时：关闭该路的演示模式依赖（`demo-violation` 仅演示模式使用），填 RTSP 地址并开启 `pullEnabled`，把 `ai.remote.enabled` 置为 `true`；`stream_url` 可填 ZLMediaKit / go2rtc 转出的 HTTP-FLV 或 HLS 地址用于预览

### 6. 链路验证

```bash
# 需已启动 start-demo 与后端（会校验 FLV 流、实时快照、抓帧告警、抓拍图、WebSocket 推送）
node scripts/stream/verify-stream.mjs
```

## 六、核心流程

```
摄像头(RTSP/HTTP) → AI 识别（AiStreamSimulator / ai-service / 第三方算法）
        │ POST /api/ai/detections { cameraId, violationType, confidence, boxes }
        ▼
AlertService.ingest()
   ├─ 写入 violation_alert（状态 PENDING）
   ├─ 自动创建 work_order（按违章类型计算优先级，写入 CREATE 日志）
   └─ WebSocket 广播 ALERT / WORKORDER → 大屏、告警页、工单页实时刷新
        ▼
工单闭环：PENDING ──START──▶ PROCESSING ──SUBMIT──▶ REVIEWING ──APPROVE──▶ CLOSED
                                          ◀──REJECT──┘
每次动作：更新 work_order + work_order_log + 同步 violation_alert 状态 + 推送 WORKORDER
```

### 违章类型与工单优先级

| 违章类型 | 优先级 |
| --- | --- |
| 未佩戴安全帽、未系安全带、靠近带电区域、明火作业、违规攀爬脚手架 | HIGH（高） |
| 未穿反光衣、违规吸烟、未设置安全围栏 | MEDIUM（中） |
| 作业中使用手机 | LOW（低） |

### WebSocket 消息格式（`/ws/alerts`）

```json
{
  "type": "ALERT",
  "data": {
    "id": "101",
    "alertNo": "AL20261222200101001",
    "cameraId": "3",
    "cameraName": "构架吊装作业区",
    "area": "变电站施工区",
    "violationType": "未佩戴安全帽",
    "confidence": 0.93,
    "boxes": "[{\"label\":\"未佩戴安全帽\",\"confidence\":0.93,\"x\":0.25,\"y\":0.3,\"w\":0.15,\"h\":0.3}]",
    "status": "PENDING",
    "detectedTime": "2026-12-22 20:01:01"
  },
  "timestamp": "2026-12-22 20:01:01"
}
```

`type` 取值：`ALERT`（新告警）、`WORKORDER`（工单创建/流转）、`ALERT_CONFIRM`（告警确认）。

## 七、接口清单

统一响应：`{ "code": 0, "message": "success", "data": ... }`，`code != 0` 表示失败。除登录、AI 检测接入外均需 `Authorization: Bearer <token>`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录 `{username, password}`，返回 `token` 与用户信息 |
| GET | `/api/auth/me` | 当前登录用户 |
| GET | `/api/cameras?keyword=&area=&online=` | 摄像头列表 |
| POST | `/api/cameras` | 新增摄像头 |
| PUT | `/api/cameras/{id}` | 编辑摄像头 / 上下线 |
| DELETE | `/api/cameras/{id}` | 删除摄像头 |
| POST | `/api/cameras/{id}/heartbeat` | 设备心跳（置为在线） |
| GET | `/api/cameras/{id}/snapshot` | 最新实时抽帧快照（JPEG，无则 404） |
| GET | `/snapshots/alerts/{name}.jpg` | 告警抓拍图静态访问（来源 `video.snapshot-dir`） |
| GET | `/api/alerts?current=&size=&violationType=&status=&area=&keyword=&start=&end=` | 告警分页 |
| GET | `/api/alerts/{id}` | 告警详情（含关联工单、流转日志、确认记录） |
| POST | `/api/alerts/{id}/confirm` | 告警确认 `{result: REAL/FALSE, remark}` |
| POST | `/api/alerts/{id}/ai-review` | 告警 AI 二次研判 |
| GET | `/api/workorders?current=&size=&status=&priority=&keyword=` | 工单分页 |
| GET | `/api/workorders/{id}` | 工单详情（含告警与日志） |
| GET | `/api/workorders/stats` | 工单闭环统计（各状态数量、闭环率、平均闭环时长） |
| POST | `/api/workorders/{id}/action` | 工单流转 `{action: START/SUBMIT/APPROVE/REJECT, operator, assignee, remark, rectifyDesc, rectifyImage}` |
| GET/POST/PUT/DELETE | `/api/teams`、`/api/teams/{id}` | 班组管理 |
| GET/POST/PUT/DELETE | `/api/workers`、`/api/workers/{id}` | 人员档案管理 |
| POST | `/api/workers/{id}/entry`、`/exit` | 入场/退场登记 |
| GET/POST/PUT/DELETE | `/api/rules`、`/api/rules/{id}` | 违章规则管理 |
| GET/POST/PUT/DELETE | `/api/knowledge/docs`、`/api/knowledge/docs/{id}` | 安全知识库文档管理 |
| POST/GET | `/api/ai/advice`、`/api/ai/advice/{id}` | 生成/查询 AI 建议（`adviceType: RISK/RECTIFY/BRIEFING/QA`） |
| POST | `/api/ai/advice/{id}/adopt`、`/reject` | 采纳（可修改内容）/驳回建议 |
| POST | `/api/ai/chat` | 智能问答 `{question}`，返回回答、引用来源与模型名 |
| POST | `/api/ai/detections` | AI 检测结果接入（免登录，自动生成告警+工单+推送） |
| POST | `/api/ai/simulate` | 模拟一条违章事件（可传 `cameraId`、`violationType`） |
| GET | `/api/dashboard/overview` | 大屏聚合数据（KPI、图表、最新告警、摄像头、各摄像头最新告警） |

## 八、后续优化方向

- 引入真实视频流网关（如 ZLMediaKit / go2rtc）与 GB/T 28181 信令接入，将 RTSP 转 HLS/WebRTC，前端直接播放现场视频
- 将 `ai-service` 接入 YOLO 安全帽/反光衣/安全带检测模型与区域入侵、抽烟、明火算法
- 数据权限细化到项目/区域/单位隔离，补充操作审计日志与敏感字段加密
- 告警抓拍图存储（MinIO / OSS）、整改照片上传与知识库文档文件上传
- 引入 Redis 缓存/实时快照、TDengine 时序指标，高并发场景下 WebSocket 广播替换为消息队列/Redis Pub/Sub
- 工单超时升级督办、短信/企业微信/钉钉通知、导出报表
- 前端迁移至 Pinia + ElementPlus，WebSocket 升级为 STOMP 主题订阅
