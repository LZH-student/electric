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

/** ViolationRule 实体 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("violation_rule")
public class ViolationRule {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String violationType;
    private String alarmLevel;
    private java.math.BigDecimal threshold;
    private String area;
    private Integer enabled;
    private String description;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
