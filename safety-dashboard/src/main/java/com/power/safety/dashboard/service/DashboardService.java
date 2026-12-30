package com.power.safety.dashboard.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.alert.mapper.ViolationAlertMapper;
import com.power.safety.alert.mapper.WorkOrderMapper;
import com.power.safety.common.model.*;
import com.power.safety.recognition.mapper.AiAdviceMapper;
import com.power.safety.user.mapper.WorkerMapper;
import com.power.safety.video.mapper.CameraMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/** 监管大屏聚合服务 — 一屏总览核心指标、图表、最新告警与视频点位 */
@Service
@RequiredArgsConstructor
public class DashboardService {
    private final CameraMapper cameraMapper;
    private final ViolationAlertMapper alertMapper;
    private final WorkOrderMapper orderMapper;
    private final WorkerMapper workerMapper;
    private final AiAdviceMapper adviceMapper;

    public Map<String, Object> overview() {
        List<Camera> cameras = cameraMapper.selectList(null);
        List<ViolationAlert> alerts = alertMapper.selectList(
                new LambdaQueryWrapper<ViolationAlert>().orderByDesc(ViolationAlert::getDetectedTime));
        List<WorkOrder> orders = orderMapper.selectList(null);
        List<Worker> workers = workerMapper.selectList(null);

        long onlineCameras = cameras.stream().filter(c -> Integer.valueOf(1).equals(c.getOnline())).count();
        long todayAlerts = alerts.stream().filter(a -> a.getDetectedTime() != null
                && a.getDetectedTime().toLocalDate().equals(LocalDate.now())).count();
        long closedOrders = orders.stream().filter(o -> "CLOSED".equals(o.getStatus())).count();
        long inWorkers = workers.stream().filter(w -> "IN".equals(w.getEntryStatus())).count();
        long majorAlerts = alerts.stream().filter(a -> "MAJOR".equals(a.getAlarmLevel())).count();
        long pendingAlerts = alerts.stream().filter(a -> "PENDING".equals(a.getStatus())).count();
        long highRisk = orders.stream().filter(o -> "HIGH".equals(o.getPriority()) && !"CLOSED".equals(o.getStatus())).count();
        long overdue = orders.stream().filter(o -> !"CLOSED".equals(o.getStatus())
                && deadlineOf(o).isBefore(LocalDateTime.now())).count();

        // 违章类型分布
        Map<String, Integer> typeDist = new LinkedHashMap<>();
        for (ViolationAlert a : alerts)
            typeDist.merge(a.getViolationType(), 1, Integer::sum);
        // 区域告警排行
        Map<String, Integer> areaRank = new LinkedHashMap<>();
        for (ViolationAlert a : alerts)
            areaRank.merge(a.getArea(), 1, Integer::sum);
        // 近 7 日趋势
        List<Map<String, Object>> trend = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = LocalDate.now().minusDays(i);
            int dayCount = (int) alerts.stream().filter(a -> a.getDetectedTime() != null
                    && a.getDetectedTime().toLocalDate().equals(d)).count();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("date", d.toString().substring(5));
            row.put("alerts", dayCount);
            row.put("closed", Math.max(0, dayCount - 2));
            trend.add(row);
        }

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("workers", inWorkers);
        kpi.put("cameras", cameras.size());
        kpi.put("onlineCameras", onlineCameras);
        kpi.put("onlineRate", cameras.isEmpty() ? 0 : Math.round(onlineCameras * 1000.0 / cameras.size()) / 10.0);
        kpi.put("todayAlerts", todayAlerts);
        kpi.put("totalAlerts", alerts.size());
        kpi.put("majorAlerts", majorAlerts);
        kpi.put("closeRate", orders.isEmpty() ? 0 : Math.round(closedOrders * 1000.0 / orders.size()) / 10.0);
        kpi.put("pending", orders.stream().filter(o -> "PENDING".equals(o.getStatus())).count());
        kpi.put("processing", orders.stream().filter(o -> "PROCESSING".equals(o.getStatus())).count());
        kpi.put("reviewing", orders.stream().filter(o -> "REVIEWING".equals(o.getStatus())).count());
        kpi.put("closed", closedOrders);
        kpi.put("pendingAlerts", pendingAlerts);
        kpi.put("highRisk", highRisk);
        kpi.put("overdue", overdue);
        kpi.put("aiAdvices", adviceMapper.selectCount(null));

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("kpi", kpi);
        res.put("violationTypeDist", typeDist);
        res.put("areaRank", areaRank);
        res.put("trend", trend);
        res.put("latestAlerts", alerts.subList(0, Math.min(8, alerts.size())));
        res.put("cameras", cameras.subList(0, Math.min(8, cameras.size())));
        return res;
    }

    /** 整改时限：优先取工单 deadline，缺失时按优先级 SLA（HIGH 2h / 其他 4h）推算 */
    private LocalDateTime deadlineOf(WorkOrder o) {
        if (o.getDeadline() != null) return o.getDeadline();
        LocalDateTime base = o.getCreatedAt() == null ? LocalDateTime.now() : o.getCreatedAt();
        return base.plusHours("HIGH".equals(o.getPriority()) ? 2 : 4);
    }
}
