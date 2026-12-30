package com.power.safety.alert.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.power.safety.alert.mapper.ViolationAlertMapper;
import com.power.safety.alert.mapper.WorkOrderLogMapper;
import com.power.safety.alert.mapper.WorkOrderMapper;
import com.power.safety.common.event.ViolationDetectedEvent;
import com.power.safety.common.exception.BusinessException;
import com.power.safety.common.model.PageResult;
import com.power.safety.common.model.ViolationAlert;
import com.power.safety.common.model.WorkOrder;
import com.power.safety.common.model.WorkOrderLog;
import com.power.safety.user.websocket.AlertWebSocketHandler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/** 告警与工单闭环核心服务 — 发现 → 确认 → 派单 → 整改 → 复核 → 归档 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AlertService {
    private static final DateTimeFormatter TS = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final Map<String, String> PRIORITY = Map.of(
            "未戴安全帽","HIGH","未系安全带","HIGH","靠近带电区域","HIGH","明火作业","HIGH","违规攀爬脚手架","HIGH",
            "未穿反光衣","MEDIUM","违规吸烟","MEDIUM","未设置安全围栏","MEDIUM",
            "作业中使用手机","LOW");
    private static final Map<String, String> TEAM = Map.of(
            "高处作业面","架子工班","吊装作业区","起重安装班","动火作业区","电气焊班","主变区","电气试验班");

    private final ViolationAlertMapper alertMapper;
    private final WorkOrderMapper orderMapper;
    private final WorkOrderLogMapper logMapper;
    private final AlertWebSocketHandler ws;
    private final ObjectMapper objectMapper;

    /** 监听违章检出事件 → 入库告警 + 自动派单 + WebSocket 广播 */
    @EventListener
    @Transactional
    public void onDetected(ViolationDetectedEvent e) {
        String now = LocalDateTime.now().format(TS);
        String alertNo = "AL" + now + String.format("%03d", new Random().nextInt(1000));
        String level = e.getAlarmLevel() == null ? "SERIOUS" : e.getAlarmLevel();
        ViolationAlert alert = ViolationAlert.builder()
                .alertNo(alertNo).cameraId(e.getCameraId())
                .cameraName(e.getCameraName() == null ? "AI 识别点位" : e.getCameraName())
                .area(e.getArea() == null ? "变电站施工区" : e.getArea())
                .violationType(e.getViolationType() == null ? "未戴安全帽" : e.getViolationType())
                .alarmLevel(level)
                .confidence(BigDecimal.valueOf(e.getConfidence() == null ? 0.93 : e.getConfidence()))
                .boxes(e.getBoxes()).snapshotUrl(e.getSnapshotUrl())
                .status("PENDING").detectedTime(LocalDateTime.now()).createdAt(LocalDateTime.now()).build();
        alertMapper.insert(alert);

        String orderNo = "WO" + now + String.format("%03d", new Random().nextInt(1000));
        String priority = PRIORITY.getOrDefault(alert.getViolationType(), "MEDIUM");
        WorkOrder order = WorkOrder.builder()
                .orderNo(orderNo).alertId(alert.getId()).alertNo(alertNo)
                .violationType(alert.getViolationType()).alarmLevel(level).priority(priority)
                .area(alert.getArea()).teamName(TEAM.getOrDefault(alert.getArea(), "综合施工班"))
                .status("PENDING").deadline(LocalDateTime.now().plusHours("HIGH".equals(priority) ? 2 : 4))
                .createdAt(LocalDateTime.now()).build();
        orderMapper.insert(order);
        addLog(order.getId(), "CREATE", "AI 引擎", "告警 " + alertNo + " 自动生成工单");

        broadcast("ALERT", alert);
        broadcast("WORKORDER", order);
        log.info("违章入库并派单: alertNo={}, orderNo={}, type={}", alertNo, orderNo, alert.getViolationType());
    }

    public PageResult<ViolationAlert> page(long current, long size, String violationType, String status,
                                           String area, String keyword) {
        LambdaQueryWrapper<ViolationAlert> q = new LambdaQueryWrapper<>();
        if (violationType != null && !violationType.isBlank()) q.eq(ViolationAlert::getViolationType, violationType);
        if (status != null && !status.isBlank()) q.eq(ViolationAlert::getStatus, status);
        if (area != null && !area.isBlank()) q.eq(ViolationAlert::getArea, area);
        if (keyword != null && !keyword.isBlank())
            q.and(x -> x.like(ViolationAlert::getAlertNo, keyword).or().like(ViolationAlert::getCameraName, keyword));
        Page<ViolationAlert> p = alertMapper.selectPage(new Page<>(current, size), q.orderByDesc(ViolationAlert::getDetectedTime));
        return PageResult.<ViolationAlert>builder().records(p.getRecords()).total(p.getTotal())
                .current(current).size(size).build();
    }

    public ViolationAlert getAlert(Long id) { return alertMapper.selectById(id); }

    @Transactional
    public void confirm(Long id, String result, String remark) {
        ViolationAlert a = alertMapper.selectById(id);
        if (a == null) throw new BusinessException("告警不存在: " + id);
        a.setConfirmResult(result);
        a.setConfirmRemark(remark);
        a.setStatus("FALSE_ALARM".equals(result) ? "FALSE_ALARM" : "CONFIRMED");
        a.setUpdatedAt(LocalDateTime.now());
        alertMapper.updateById(a);
        broadcast("ALERT_CONFIRM", a);
    }

    // ==================== 工单闭环 ====================
    public PageResult<WorkOrder> orderPage(long current, long size, String status, String priority, String keyword) {
        LambdaQueryWrapper<WorkOrder> q = new LambdaQueryWrapper<>();
        if (status != null && !status.isBlank()) q.eq(WorkOrder::getStatus, status);
        if (priority != null && !priority.isBlank()) q.eq(WorkOrder::getPriority, priority);
        if (keyword != null && !keyword.isBlank())
            q.and(x -> x.like(WorkOrder::getOrderNo, keyword).or().like(WorkOrder::getTeamName, keyword));
        Page<WorkOrder> p = orderMapper.selectPage(new Page<>(current, size), q.orderByDesc(WorkOrder::getCreatedAt));
        return PageResult.<WorkOrder>builder().records(p.getRecords()).total(p.getTotal())
                .current(current).size(size).build();
    }
    public WorkOrder getOrder(Long id) { return orderMapper.selectById(id); }
    public List<WorkOrderLog> orderLogs(Long orderId) {
        return logMapper.selectList(new LambdaQueryWrapper<WorkOrderLog>()
                .eq(WorkOrderLog::getOrderId, orderId).orderByAsc(WorkOrderLog::getId));
    }
    public Map<String, Object> orderStats() {
        List<WorkOrder> all = orderMapper.selectList(null);
        Map<String, Long> counts = new HashMap<>();
        long closed = 0;
        for (WorkOrder o : all) {
            counts.merge(o.getStatus(), 1L, Long::sum);
            if ("CLOSED".equals(o.getStatus())) closed++;
        }
        Map<String, Object> res = new HashMap<>();
        res.put("total", all.size());
        res.put("closed", closed);
        res.put("pending", counts.getOrDefault("PENDING", 0L));
        res.put("processing", counts.getOrDefault("PROCESSING", 0L));
        res.put("reviewing", counts.getOrDefault("REVIEWING", 0L));
        res.put("closeRate", all.isEmpty() ? 0 : Math.round(closed * 1000.0 / all.size()) / 10.0);
        return res;
    }

    /** 工单状态机流转：START / SUBMIT / APPROVE / REJECT */
    @Transactional
    public WorkOrder action(Long id, String action, String operator, String remark, String rectifyDesc, String rectifyImage) {
        WorkOrder o = orderMapper.selectById(id);
        if (o == null) throw new BusinessException("工单不存在: " + id);
        String next = switch (action == null ? "" : action.toUpperCase()) {
            case "START" -> "PROCESSING";
            case "SUBMIT" -> "REVIEWING";
            case "APPROVE" -> "CLOSED";
            case "REJECT" -> "PROCESSING";
            default -> throw new BusinessException("无效的工单动作: " + action);
        };
        o.setStatus(next);
        o.setUpdatedAt(LocalDateTime.now());
        if (rectifyDesc != null && !rectifyDesc.isBlank()) o.setRectifyDesc(rectifyDesc);
        if (rectifyImage != null && !rectifyImage.isBlank()) o.setRectifyImage(rectifyImage);
        orderMapper.updateById(o);
        addLog(id, action, operator == null ? "安全员" : operator,
                remark == null ? "工单流转至 " + next : remark);

        // 同步告警状态
        if (o.getAlertId() != null) {
            ViolationAlert a = alertMapper.selectById(o.getAlertId());
            if (a != null) {
                a.setStatus("CLOSED".equals(next) ? "TRANSFERRED" : "CONFIRMED");
                a.setUpdatedAt(LocalDateTime.now());
                alertMapper.updateById(a);
            }
        }
        broadcast("WORKORDER", o);
        return o;
    }

    private void addLog(Long orderId, String action, String operator, String remark) {
        logMapper.insert(WorkOrderLog.builder().orderId(orderId).action(action)
                .operator(operator).remark(remark).createdAt(LocalDateTime.now()).build());
    }
    private void broadcast(String type, Object data) {
        try {
            Map<String, Object> msg = new LinkedHashMap<>();
            msg.put("type", type);
            msg.put("data", data);
            msg.put("timestamp", LocalDateTime.now().toString());
            ws.broadcast(objectMapper.writeValueAsString(msg));
        } catch (Exception e) { log.warn("WebSocket 广播失败: {}", e.getMessage()); }
    }
}
