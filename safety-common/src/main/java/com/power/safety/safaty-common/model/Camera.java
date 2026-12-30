package com.power.safety.common.model;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

/** Camera 实体 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("camera")
public class Camera {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String code;
    private String name;
    private String area;
    private String pointType;
    private String protocol;
    private String rtspUrl;
    private String streamUrl;
    private Integer online;
    private Integer aiEnabled;
    private String quality;
    private String demoViolation;
    private java.time.LocalDateTime lastOnline;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
