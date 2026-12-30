package com.power.safety.common.event;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** 违章检出领域事件 — 模块间通过 Spring 事件解耦，杜绝循环依赖 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ViolationDetectedEvent {
    private Long cameraId;
    private String cameraName;
    private String area;
    private String violationType;
    private String alarmLevel;
    private Double confidence;
    private String boxes;
    private String snapshotUrl;
}
