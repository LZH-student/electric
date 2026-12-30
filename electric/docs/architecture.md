# 系统架构与模块说明

## 1. 总体架构

平台采用 **Spring Boot 模块化单体 + Vue 3 前端模块化** 架构，按业务边界划分为五个核心模块：

| 模块 | 英文标识 | 后端包 | 前端目录 | 职责 |
| --- | --- | --- | --- | --- |
| 登录鉴权 | `auth` | `com.power.safety.modules.auth` | `views/auth`、`api/modules/auth.js`、`router/modules/auth.js` | 登录、JWT 签发校验、无状态安全过滤链 |
| 监管数据大屏 | `dashboard` | `com.power.safety.modules.dashboard` | `views/dashboard`、`api/modules/dashboard.js`、`router/modules/dashboard.js` | KPI、违章分布、区域排行、趋势、实时告警与视频墙数据聚合 |
| 现场视频流接入 | `video` | `com.power.safety.modules.video` | `views/video`、`components/video`、`api/modules/video.js`、`router/modules/video.js` | 摄像头台账、心跳、FFmpeg 拉流抽帧、实时快照/抓拍图 |
| 违章行为识别 | `recognition` | `com.power.safety.modules.recognition` | `views/recognition`、`api/modules/recognition.js`、`router/modules/recognition.js` | AI 识别结果接入、模拟识别、视频帧分析、违章规则、知识库、AI 辅助决策 |
| 告警工单闭环 | `alert` | `com.power.safety.modules.alert` | `views/alert`、`api/modules/alert.js`、`router/modules/alert.js` | 违章告警、工单状态机、流转日志、责任班组/人员档案、WebSocket 推送 |

跨模块共享能力位于 `com.power.safety.common`：统一响应 `ApiResponse`、分页 `PageResult`、业务异常 `BizException`、全局异常处理、Jackson/MyBatis-Plus/CORS/模块静态资源配置以及演示数据初始化 `DataInitializer`。

```
┌──────────────────────────── 前端 Vue 3 + Vite + ECharts ────────────────────────────┐
│  modules: auth 登录 │ dashboard 大屏 │ video 视频接入 │ recognition 规则/AI │ alert 告警/工单/人员 │
│         │ HTTP REST /api/*                       ▲ WebSocket /ws/alerts              │
└─────────┼────────────────────────────────────────┼──────────────────────────────────┘
          ▼                                        │
┌──────────────────────────── 后端 Spring Boot 3 ──┴──────────────────────────────────┐
│  common: ApiResponse / PageResult / BizException / GlobalExceptionHandler / 公共配置   │
│                                                                                      │
│  modules.auth        登录鉴权：AuthController → AuthService → AppUserMapper           │
│  modules.dashboard   监管大屏：DashboardController → DashboardService → 各模块 Mapper  │
│  modules.video       视频接入：CameraController → CameraService / VideoPullService     │
│                              → VideoFrameGrabber / SnapshotService                    │
│  modules.recognition 违章识别：AiController / ViolationRuleController / AiAdvisor...   │
│                              → VideoAnalysisService / AiStreamSimulator → AlertService │
│  modules.alert       告警闭环：AlertController / WorkOrderController / Team / Worker   │
│                              → AlertService / WorkOrderService → Mapper + WebSocket    │
└──────────────────────────────────────▲──────────────────────────────────────────────┘
                                       │ POST /api/ai/detections
                      ┌────────────────┴────────────────┐
                      │  ai-service (FastAPI，可选)      │
                      │  模拟推送 / YOLO+OpenCV 真实识别  │
                      └─────────────────────────────────┘
```

## 2. 后端目录结构

```
backend/
├── pom.xml
└── src
    ├── main
    │   ├── java/com/power/safety
    │   │   ├── ElectricSafetyApplication.java          # 启动类
    │   │   ├── common/                                  # 跨模块公共层
    │   │   │   ├── ApiResponse.java / PageResult.java / BizException.java
    │   │   │   ├── GlobalExceptionHandler.java
    │   │   │   └── config/                              # Jackson / MyBatis-Plus / CORS / 模块静态资源 / 数据初始化
    │   │   └── modules/
    │   │       ├── auth/                                # 登录鉴权模块
    │   │       │   ├── controller/AuthController.java
    │   │       │   ├── service/AuthService.java
    │   │       │   ├── entity/AppUser.java
    │   │       │   ├── mapper/AppUserMapper.java
    │   │       │   ├── util/JwtUtil.java
    │   │       │   ├── security/AuthUser.java / JwtAuthFilter.java
    │   │       │   ├── config/SecurityConfig.java
    │   │       │   └── package-info.java
    │   │       ├── dashboard/                           # 监管数据大屏模块
    │   │       │   ├── controller/DashboardController.java
    │   │       │   ├── service/DashboardService.java
    │   │       │   ├── entity/StatItem.java
    │   │       │   ├── util/DashboardTimeUtil.java
    │   │       │   ├── config/DashboardProperties.java
    │   │       │   └── package-info.java
    │   │       ├── video/                               # 现场视频流接入模块
    │   │       │   ├── controller/CameraController.java
    │   │       │   ├── service/CameraService.java / VideoPullService.java / SnapshotService.java
    │   │       │   ├── entity/Camera.java
    │   │       │   ├── mapper/CameraMapper.java
    │   │       │   ├── util/VideoFrameGrabber.java
    │   │       │   ├── config/VideoProperties.java / VideoResourceConfig.java
    │   │       │   └── package-info.java
    │   │       ├── recognition/                         # 违章行为识别模块
    │   │       │   ├── controller/AiController.java / ViolationRuleController.java
    │   │       │   │            AiAdvisorController.java / KnowledgeController.java
    │   │       │   ├── service/VideoAnalysisService.java / AiStreamSimulator.java
    │   │       │   │           ViolationRuleService.java / KnowledgeService.java / AiAdvisorService.java
    │   │       │   ├── entity/ViolationRule.java / KnowledgeDoc.java / AiAdvice.java
    │   │       │   ├── mapper/ViolationRuleMapper.java / KnowledgeDocMapper.java / AiAdviceMapper.java
    │   │       │   ├── dto/AiDetectionRequest.java
    │   │       │   ├── util/DetectionBoxUtil.java
    │   │       │   ├── config/AiProperties.java
    │   │       │   └── package-info.java
    │   │       └── alert/                               # 告警工单闭环模块
    │   │           ├── controller/AlertController.java / WorkOrderController.java
    │   │           │            TeamController.java / WorkerController.java
    │   │           ├── service/AlertService.java / WorkOrderService.java
    │   │           │           TeamService.java / WorkerService.java
    │   │           ├── entity/ViolationAlert.java / AlertFeedback.java / WorkOrder.java
    │   │           │          WorkOrderLog.java / Team.java / Worker.java
    │   │           ├── mapper/...                       # 对应 MyBatis-Plus Mapper
    │   │           ├── dto/WorkOrderActionRequest.java
    │   │           ├── util/SerialNoGenerator.java
    │   │           ├── websocket/AlertWebSocketHandler.java / WsPushService.java
    │   │           ├── config/WebSocketConfig.java
    │   │           └── package-info.java
    │   └── resources
    │       ├── application.yml / application-mysql.yml
    │       ├── db/schema.sql
    │       ├── static/                                  # 前端构建产物（单端口部署）
    │       └── modules/{auth,dashboard,video,recognition,alert}/static/
    │                                                    # 各模块自有静态资源（manifest.json、icon.svg）
    └── test/java/com/power/safety/modules/
        ├── auth/util/JwtUtilTest.java
        ├── dashboard/util/DashboardTimeUtilTest.java
        ├── video/service/SnapshotServiceTest.java
        ├── recognition/service/ViolationRuleServiceTest.java
        └── alert/service/AlertServiceTest.java
```

### 模块内分层约定

- `controller`：HTTP 接口层，仅做参数接收、调用 Service、返回 `ApiResponse`
- `service`：业务逻辑与事务边界；跨模块调用只通过对方 Service 或 Mapper
- `entity` / `mapper`：数据库实体与 MyBatis-Plus 数据访问
- `dto`：模块对外请求/响应模型
- `util`：无状态工具类（JWT、检测框、单号、时间序列、FFmpeg 拉流器）
- `config`：模块专属配置属性与 Spring 配置（安全、WebSocket、资源映射等）
- `src/main/resources/modules/<module>/static`：模块自有静态资源，由 `ModuleAssetConfig` 映射到 `/module-assets/<module>/**`
- `src/test/java/.../modules/<module>`：模块级单元测试

### 模块配置属性

| 模块 | 配置类 | 配置前缀 | 说明 |
| --- | --- | --- | --- |
| auth | `SecurityConfig` / `JwtUtil` | `security.jwt` | JWT 密钥与有效期 |
| dashboard | `DashboardProperties` | `dashboard` | 趋势天数 `trend-days`、最新告警条数 `latest-alert-limit` |
| video | `VideoProperties` | `video` | FFmpeg 路径、抽帧帧率、快照目录、冷却/同步间隔 |
| recognition | `AiProperties` | `ai` | 远程识别 `ai.remote`、大模型辅助决策 `ai.llm` |
| alert | `WebSocketConfig` | — | `/ws/alerts` 实时推送端点 |

## 3. 前端目录结构

```
frontend/
├── package.json
├── vite.config.js
└── src/
    ├── main.js
    ├── App.vue                                         # 顶栏、导航、全局 WebSocket 状态
    ├── api/
    │   ├── request.js                                  # fetch 封装、JWT 注入、统一错误处理
    │   ├── index.js                                    # 聚合各模块 API 为 api 对象
    │   └── modules/{auth,dashboard,video,recognition,alert}.js
    ├── components/
    │   ├── AppModal.vue / BaseChart.vue                # 公共组件
    │   └── video/CameraPreview.vue                     # 视频接入模块组件（大屏/告警/工单复用）
    ├── views/
    │   ├── auth/Login.vue                              # 登录界面
    │   ├── dashboard/Dashboard.vue                     # 监管数据大屏
    │   ├── video/Cameras.vue                           # 现场视频流接入
    │   ├── recognition/AiAdvisor.vue / Rules.vue / Knowledge.vue
    │   └── alert/Alerts.vue / WorkOrders.vue / Workers.vue
    ├── router/
    │   ├── index.js                                    # 路由聚合与登录守卫
    │   └── modules/{auth,dashboard,video,recognition,alert}.js
    ├── store/
    │   ├── auth.js                                     # 登录态（token / user）响应式存储
    │   └── index.js
    ├── utils/
    │   ├── constants.js                                # 区域、违章类型、状态字典与格式化工具
    │   └── ws.js                                       # WebSocket 单例（自动重连）
    └── styles/main.css                                 # 深色科技风主题样式
```

## 4. 数据表

- `app_user`：平台登录账号与角色（`auth` 模块）
- `camera`：摄像头台账，记录区域、安装位置、RTSP/拉流地址、预览流地址、在线状态、是否启用服务端拉流分析（`pull_enabled`）、演示识别违章类型（`demo_violation`）与心跳（`video` 模块）
- `violation_alert`：AI 违章告警，包含违章类型、置信度、抓拍图地址（`snapshot_url`）、检测框 JSON、状态、检测时间（`alert` 模块）
- `alert_feedback`：告警真实/误报确认记录（`alert` 模块）
- `violation_rule`：违章类型、级别、置信度阈值与适用范围（`recognition` 模块）
- `knowledge_doc`：安规条文、事故案例、整改标准等知识文档（`recognition` 模块）
- `ai_advice`：AI 研判/整改建议与采纳留痕（`recognition` 模块）
- `work_order`：整改工单，与告警一对一关联，记录优先级、责任人、整改说明、审核意见、闭环时间（`alert` 模块）
- `work_order_log`：工单流转日志（CREATE / START / SUBMIT / APPROVE / REJECT）（`alert` 模块）
- `team` / `worker`：责任班组与作业人员档案，用于违章到人、责任到班组（`alert` 模块）

## 5. 工单状态机

```
                 START                  SUBMIT                 APPROVE
  PENDING ─────────────▶ PROCESSING ────────────▶ REVIEWING ─────────────▶ CLOSED
  待处理                    整改中                  待审核                   已闭环
                              ▲                      │
                              └─────── REJECT ───────┘
                                    审核驳回（必须填写原因）
```

- 每次流转同时更新 `work_order.status`、追加 `work_order_log`、同步 `violation_alert.status`，并广播 `WORKORDER` 消息
- `CLOSED` 时写入 `close_time`，大屏闭环率 = 已闭环工单数 / 工单总数

## 6. 检测框坐标规范

AI 推送的 `boxes` 为数组，每个检测框使用相对画面的归一化坐标：

```json
{ "label": "未佩戴安全帽", "confidence": 0.93, "x": 0.25, "y": 0.30, "w": 0.15, "h": 0.30 }
```

`x/y` 为左上角比例，`w/h` 为宽高比例（0~1），后端 `DetectionBoxUtil` 统一裁剪到 `[0,1]`。前端 `CameraPreview.vue` 以百分比绝对定位叠加到视频/模拟画面之上；告警已闭环时检测框显示为琥珀色。

## 7. 视频接入与识别链路

```
demo-site.mp4 ──FFmpeg 循环推流──▶ 中继 node-media-server (RTMP 1935 / HTTP-FLV 8000)
                                        │                          │
                        video.VideoPullService 拉流      浏览器 CameraPreview 预览弹窗
                        (每路一个 FFmpeg 进程)            (mpegts.js 播放 .flv / hls.js 播放 .m3u8)
                                        │  image2pipe MJPEG 帧（2fps, 960px）
                                        ▼
                        video.SnapshotService 保存实时快照
                        GET /api/cameras/{id}/snapshot（大屏、列表每秒轮询）
                                        │  每 2.5s 取一帧
                                        ▼
                        recognition.VideoAnalysisService
                          ├─ AiProperties.remote 启用时调用 ai-service /analyze
                          ├─ 演示识别（camera.demoViolation）
                          ├─ 冷却 11s → 保存抓拍图 /snapshots/alerts/AL-xxx.jpg
                          └─ alert.AlertService.ingest → violation_alert + work_order + WebSocket
```

关键类：
- `modules.video.util.VideoFrameGrabber`：单路 FFmpeg 拉流抽帧器，支持 RTSP/RTMP/HTTP-FLV 与本地视频文件，断流自动重连
- `modules.video.service.VideoPullService`：按 `pullEnabled=1 && online=1` 维护拉流进程、保存实时快照、调度帧分析
- `modules.video.service.SnapshotService`：`data/snapshots/live`（覆盖写）与 `data/snapshots/alerts`（永久保留）存储，经 `VideoResourceConfig` 映射 `/snapshots/**`
- `modules.recognition.service.VideoAnalysisService`：抽帧 AI 分析（演示识别 / 远程 YOLO 接口）、告警冷却、抓拍图入库
- `modules.recognition.service.AiStreamSimulator`：未开启拉流的在线摄像头定时模拟识别
- `modules.alert.service.AlertService`：告警入库、自动建工单、WebSocket 广播

## 8. 前端实时刷新策略

- `src/utils/ws.js` 维护全局唯一 WebSocket 连接，3 秒自动重连，`wsConnected` 驱动顶部状态灯
- 大屏：收到 `ALERT` 立即插入实时告警列表并高亮，700ms 防抖后重新拉取 `/api/dashboard/overview`；另每 30s 定时刷新兜底
- 告警页：收到 `ALERT` 后在首页时刷新列表
- 工单页：收到 `WORKORDER` 后刷新列表，如当前正在查看该工单详情则同步刷新详情
