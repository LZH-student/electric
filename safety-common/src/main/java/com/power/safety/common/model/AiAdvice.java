package com.power.safety.common.model;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

/** AiAdvice 实体 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("ai_advice")
public class AiAdvice {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String adviceType;
    private String title;
    private String content;
    private String reason;
    private String model;
    private String adoptStatus;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
