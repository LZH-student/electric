package com.power.safety.common.model;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

/** SysTeam 实体 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@TableName("sys_team")
public class SysTeam {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String name;
    private String unit;
    private String leader;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
