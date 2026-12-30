package com.power.safety.common.model;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/** ViolationAlert 实体 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("violation_alert")
public class ViolationAlert {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String alertNo;
    private Long cameraId;
    private String cameraName;
    private String area;
    private String violationType;
    private String alarmLevel;
    private java.math.BigDecimal confidence;
    private String boxes;
    private String snapshotUrl;
    private String status;
    private String confirmResult;
    private String confirmRemark;
    private java.time.LocalDateTime detectedTime;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
