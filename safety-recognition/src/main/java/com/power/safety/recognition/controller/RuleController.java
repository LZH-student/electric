package com.power.safety.recognition.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.model.Result;
import com.power.safety.common.model.ViolationRule;
import com.power.safety.recognition.mapper.ViolationRuleMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDateTime;
import java.util.List;

/** 违章规则库 */
@RestController
@RequestMapping("/api/rules")
@RequiredArgsConstructor
public class RuleController {
    private final ViolationRuleMapper mapper;
    @GetMapping
    public Result<List<ViolationRule>> list() {
        return Result.ok(mapper.selectList(new LambdaQueryWrapper<ViolationRule>().orderByAsc(ViolationRule::getId)));
    }
    @PostMapping
    public Result<ViolationRule> create(@RequestBody ViolationRule rule) {
        rule.setCreatedAt(LocalDateTime.now());
        mapper.insert(rule);
        return Result.ok(rule);
    }
    @PutMapping("/{id}")
    public Result<String> update(@PathVariable Long id, @RequestBody ViolationRule rule) {
        rule.setId(id);
        mapper.updateById(rule);
        return Result.ok("规则已更新");
    }
    @DeleteMapping("/{id}")
    public Result<String> delete(@PathVariable Long id) {
        mapper.deleteById(id);
        return Result.ok("规则已删除");
    }
}
