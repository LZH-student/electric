package com.power.safety.alert.controller;

import com.power.safety.alert.service.AlertService;
import com.power.safety.common.model.PageResult;
import com.power.safety.common.model.Result;
import com.power.safety.common.model.WorkOrder;
import com.power.safety.common.model.WorkOrderLog;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

/** 告警工单闭环接口 */
@RestController
@RequestMapping("/api/workorders")
@RequiredArgsConstructor
public class WorkOrderController {
    private final AlertService service;

    @GetMapping
    public Result<PageResult<WorkOrder>> page(@RequestParam(defaultValue = "1") long current,
                                              @RequestParam(defaultValue = "10") long size,
                                              @RequestParam(required = false) String status,
                                              @RequestParam(required = false) String priority,
                                              @RequestParam(required = false) String keyword) {
        return Result.ok(service.orderPage(current, size, status, priority, keyword));
    }
    @GetMapping("/stats")
    public Result<Map<String, Object>> stats() { return Result.ok(service.orderStats()); }
    @GetMapping("/{id}")
    public Result<WorkOrder> detail(@PathVariable Long id) { return Result.ok(service.getOrder(id)); }
    @GetMapping("/{id}/logs")
    public Result<List<WorkOrderLog>> logs(@PathVariable Long id) { return Result.ok(service.orderLogs(id)); }
    @PostMapping("/{id}/action")
    public Result<WorkOrder> action(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return Result.ok(service.action(id, body.get("action"), body.get("operator"),
                body.get("remark"), body.get("rectifyDesc"), body.get("rectifyImage")));
    }
}
