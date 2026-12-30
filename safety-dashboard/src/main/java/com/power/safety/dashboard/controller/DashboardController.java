package com.power.safety.dashboard.controller;

import com.power.safety.common.model.Result;
import com.power.safety.dashboard.service.DashboardService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

/** 监管数据大屏聚合接口 */
@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardController {
    private final DashboardService service;
    @GetMapping("/overview")
    public Result<Map<String, Object>> overview() { return Result.ok(service.overview()); }
}
