package com.power.safety.user.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.model.Result;
import com.power.safety.common.model.SysTeam;
import com.power.safety.user.mapper.SysTeamMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDateTime;
import java.util.List;

/** 班组管理 */
@RestController
@RequestMapping("/api/teams")
@RequiredArgsConstructor
public class TeamController {
    private final SysTeamMapper mapper;

    @GetMapping
    public Result<List<SysTeam>> list() {
        return Result.ok(mapper.selectList(new LambdaQueryWrapper<SysTeam>().orderByAsc(SysTeam::getId)));
    }
    @PostMapping
    public Result<SysTeam> create(@RequestBody SysTeam team) {
        team.setCreatedAt(LocalDateTime.now());
        mapper.insert(team);
        return Result.ok(team);
    }
    @PutMapping("/{id}")
    public Result<String> update(@PathVariable Long id, @RequestBody SysTeam team) {
        team.setId(id);
        mapper.updateById(team);
        return Result.ok("班组已更新");
    }
    @DeleteMapping("/{id}")
    public Result<String> delete(@PathVariable Long id) {
        mapper.deleteById(id);
        return Result.ok("班组已删除");
    }
}
