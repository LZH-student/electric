-- ============================================================
-- 电力施工现场AI安全监管平台 数据库初始化脚本 (MySQL 8 / H2 MODE=MySQL)
-- 遵循 power-repair 规范：BIGINT 自增主键 + created_at/updated_at 审计字段
-- ============================================================
SET FOREIGN_KEY_CHECKS = 0;

-- 用户表（六类角色：ADMIN/OWNER/MANAGER/SUPERVISOR/REGULATOR/WORKER）
CREATE TABLE IF NOT EXISTS sys_user (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    password VARCHAR(128) NOT NULL,
    real_name VARCHAR(64),
    role VARCHAR(32) NOT NULL,
    team_id BIGINT,
    phone VARCHAR(32),
    status INT DEFAULT 1,
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 班组表
CREATE TABLE IF NOT EXISTS sys_team (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    unit VARCHAR(100),
    leader VARCHAR(64),
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 人员档案库
CREATE TABLE IF NOT EXISTS worker (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    id_card VARCHAR(32),
    trade VARCHAR(64),
    cert_no VARCHAR(64),
    cert_expire DATE,
    team_id BIGINT,
    entry_status VARCHAR(16) DEFAULT 'IN',
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 视频点位库（摄像头台账）
CREATE TABLE IF NOT EXISTS camera (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    area VARCHAR(100),
    point_type VARCHAR(64),
    protocol VARCHAR(32),
    rtsp_url VARCHAR(512),
    stream_url VARCHAR(512),
    online INT DEFAULT 1,
    ai_enabled INT DEFAULT 1,
    quality VARCHAR(32) DEFAULT '正常',
    demo_violation VARCHAR(64),
    last_online DATETIME,
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 违章规则库
CREATE TABLE IF NOT EXISTS violation_rule (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    violation_type VARCHAR(64) NOT NULL,
    alarm_level VARCHAR(16) NOT NULL,
    threshold DECIMAL(4,2) DEFAULT 0.80,
    area VARCHAR(100),
    enabled INT DEFAULT 1,
    description VARCHAR(255),
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 安全知识库
CREATE TABLE IF NOT EXISTS knowledge_doc (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(64),
    content TEXT,
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 违章告警表
CREATE TABLE IF NOT EXISTS violation_alert (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    alert_no VARCHAR(64) NOT NULL UNIQUE,
    camera_id BIGINT,
    camera_name VARCHAR(100),
    area VARCHAR(100),
    violation_type VARCHAR(64) NOT NULL,
    alarm_level VARCHAR(16) NOT NULL,
    confidence DECIMAL(4,3),
    boxes TEXT,
    snapshot_url VARCHAR(512),
    status VARCHAR(24) DEFAULT 'PENDING',
    confirm_result VARCHAR(16),
    confirm_remark VARCHAR(255),
    detected_time DATETIME,
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 整改工单表
CREATE TABLE IF NOT EXISTS work_order (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_no VARCHAR(64) NOT NULL UNIQUE,
    alert_id BIGINT,
    alert_no VARCHAR(64),
    violation_type VARCHAR(64),
    alarm_level VARCHAR(16),
    priority VARCHAR(16),
    area VARCHAR(100),
    team_name VARCHAR(100),
    assignee VARCHAR(64),
    status VARCHAR(24) DEFAULT 'PENDING',
    rectify_desc VARCHAR(500),
    rectify_image VARCHAR(512),
    deadline DATETIME,
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 工单流转日志表
CREATE TABLE IF NOT EXISTS work_order_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    action VARCHAR(32),
    operator VARCHAR(64),
    remark VARCHAR(500),
    created_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- AI 辅助决策建议表
CREATE TABLE IF NOT EXISTS ai_advice (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    advice_type VARCHAR(24),
    title VARCHAR(200),
    content TEXT,
    reason TEXT,
    model VARCHAR(64),
    adopt_status VARCHAR(16) DEFAULT 'PENDING',
    created_at DATETIME,
    updated_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

SET FOREIGN_KEY_CHECKS = 1;
