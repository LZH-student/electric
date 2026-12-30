package com.power.safety.common.enums;

/** 工单闭环状态机：PENDING → PROCESSING → REVIEWING → CLOSED（可 REJECT 回退） */
public enum WorkOrderStatus {
    PENDING("待处理"), PROCESSING("整改中"), REVIEWING("待审核"), CLOSED("已闭环"), REJECTED("已驳回");
    private final String label;
    WorkOrderStatus(String label) { this.label = label; }
    public String getLabel() { return label; }
}
