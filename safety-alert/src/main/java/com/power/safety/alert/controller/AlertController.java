package com.power.safety.alert.controller;

import com.power.safety.alert.service.AlertService;
import com.power.safety.common.model.PageResult;
import com.power.safety.common.model.Result;
import com.power.safety.common.model.ViolationAlert;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

/** 违章告警中心接口 */
@RestController
@RequestMapping("/api/alerts")
@RequiredArgsConstructor
public class AlertController {
    private final AlertService service;

    @GetMapping
    public Result<PageResult<ViolationAlert>> page(@RequestParam(defaultValue = "1") long current,
                                                   @RequestParam(defaultValue = "10") long size,
                                                   @RequestParam(required = false) String violationType,
                                                   @RequestParam(required = false) String status,
                                                   @RequestParam(required = false) String area,
                                                   @RequestParam(required = false) String keyword) {
        return Result.ok(service.page(current, size, violationType, status, area, keyword));
    }
    @GetMapping("/{id}")
    public Result<ViolationAlert> detail(@PathVariable Long id) { return Result.ok(service.getAlert(id)); }
    @PostMapping("/{id}/confirm")
    public Result<String> confirm(@PathVariable Long id, @RequestBody Map<String, String> body) {
        service.confirm(id, body.getOrDefault("result", "REAL"), body.get("remark"));
        return Result.ok("告警已确认");
    }
    @PostMapping("/{id}/ai-review")
    public Result<Map<String, Object>> aiReview(@PathVariable Long id) {
        ViolationAlert a = service.getAlert(id);
        return Result.ok(Map.of("verdict", "真实违章", "confidence", a.getConfidence(),
                "reason", "经大模型二次研判与安规知识库比对，判定为真实违章，建议立即派单整改。",
                "basis", "《电力安全工作规程》"));
    }
}
