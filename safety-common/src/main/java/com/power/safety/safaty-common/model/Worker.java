package com.power.safety.common.model;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Worker 实体 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("worker")
public class Worker {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String name;
    private String idCard;
    private String trade;
    private String certNo;
    private java.time.LocalDate certExpire;
    private Long teamId;
    private String entryStatus;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
