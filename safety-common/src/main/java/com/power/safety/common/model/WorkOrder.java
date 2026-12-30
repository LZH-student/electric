package com.power.safety.common.model;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

/** WorkOrder 实体 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("work_order")
public class WorkOrder {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String orderNo;
    private Long alertId;
    private String alertNo;
    private String violationType;
    private String alarmLevel;
    private String priority;
    private String area;
    private String teamName;
    private String assignee;
    private String status;
    private String rectifyDesc;
    private String rectifyImage;
    private java.time.LocalDateTime deadline;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
