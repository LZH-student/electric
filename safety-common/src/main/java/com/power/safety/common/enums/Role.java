package com.power.safety.common.enums;

/** 用户角色 — 对应平台服务对象六类角色（ADMIN 超管放行） */
public enum Role {
    ADMIN,       // 平台管理员
    OWNER,       // 建设单位/业主项目部
    MANAGER,     // 施工项目部
    SUPERVISOR,  // 监理单位
    REGULATOR,   // 安全监管部门
    WORKER       // 班组作业人员
}
