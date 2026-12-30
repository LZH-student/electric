package com.power.safety.user.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.exception.BusinessException;
import com.power.safety.common.model.Result;
import com.power.safety.common.model.Worker;
import com.power.safety.user.mapper.WorkerMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDateTime;
import java.util.List;

/** 人员档案库 */
@RestController
@RequestMapping("/api/workers")
@RequiredArgsConstructor
public class WorkerController {
    private final WorkerMapper mapper;

    @GetMapping
    public Result<List<Worker>> list() {
        return Result.ok(mapper.selectList(new LambdaQueryWrapper<Worker>().orderByDesc(Worker::getId)));
    }
    @PostMapping
    public Result<Worker> create(@RequestBody Worker worker) {
        worker.setCreatedAt(LocalDateTime.now());
        mapper.insert(worker);
        return Result.ok(worker);
    }
    @PutMapping("/{id}")
    public Result<String> update(@PathVariable Long id, @RequestBody Worker worker) {
        worker.setId(id);
        mapper.updateById(worker);
        return Result.ok("人员档案已更新");
    }
    @DeleteMapping("/{id}")
    public Result<String> delete(@PathVariable Long id) {
        mapper.deleteById(id);
        return Result.ok("人员档案已删除");
    }
    @PostMapping("/{id}/entry")
    public Result<String> entry(@PathVariable Long id) {
        Worker w = mapper.selectById(id);
        if (w == null) throw new BusinessException("人员不存在");
        w.setEntryStatus("IN");
        mapper.updateById(w);
        return Result.ok("入场登记成功");
    }
    @PostMapping("/{id}/exit")
    public Result<String> exit(@PathVariable Long id) {
        Worker w = mapper.selectById(id);
        if (w == null) throw new BusinessException("人员不存在");
        w.setEntryStatus("OUT");
        mapper.updateById(w);
        return Result.ok("退场登记成功");
    }
}
