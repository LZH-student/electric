package com.power.safety.recognition.controller;

import com.power.safety.common.event.ViolationDetectedEvent;
import com.power.safety.common.model.AiAdvice;
import com.power.safety.common.model.Result;
import com.power.safety.recognition.service.AiAdvisorService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

/** AI 辅助决策 + 违章识别结果接入（免登录，供边缘设备/外部 AI 服务推送） */
@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {
    private final AiAdvisorService advisorService;
    private final ApplicationEventPublisher publisher;

    @PostMapping("/advice")
    public Result<AiAdvice> advice(@RequestParam(defaultValue = "RISK") String adviceType,
                                   @RequestParam(required = false) String topic) {
        return Result.ok(advisorService.generate(adviceType, topic));
    }
    @GetMapping("/advice")
    public Result<List<AiAdvice>> listAdvice() { return Result.ok(advisorService.list()); }
    @GetMapping("/advice/{id}")
    public Result<AiAdvice> getAdvice(@PathVariable Long id) { return Result.ok(advisorService.getById(id)); }
    @PostMapping("/advice/{id}/adopt")
    public Result<String> adopt(@PathVariable Long id, @RequestBody(required = false) Map<String, String> body) {
        advisorService.adopt(id, body == null ? null : body.get("content"));
        return Result.ok("建议已采纳");
    }
    @PostMapping("/advice/{id}/reject")
    public Result<String> reject(@PathVariable Long id) {
        advisorService.reject(id);
        return Result.ok("建议已驳回");
    }
    @PostMapping("/chat")
    public Result<Map<String, Object>> chat(@RequestBody Map<String, String> body) {
        return Result.ok(advisorService.chat(body.get("question")));
    }

    /** 外部 AI 服务推送真实识别结果 → 发布领域事件，由 alert 模块入库与闭环 */
    @PostMapping("/detections")
    public Result<String> detections(@RequestBody ViolationDetectedEvent event) {
        publisher.publishEvent(event);
        return Result.ok("识别结果已接收");
    }
    /** 手动模拟一条违章事件 */
    @PostMapping("/simulate")
    public Result<String> simulate(@RequestBody(required = false) Map<String, Object> body) {
        String type = body == null ? null : (String) body.get("violationType");
        publisher.publishEvent(ViolationDetectedEvent.builder()
                .cameraId(body != null && body.get("cameraId") != null ? Long.valueOf(body.get("cameraId").toString()) : 1L)
                .cameraName("高处作业面 A-03").area("变电站施工区")
                .violationType(type == null ? "未戴安全帽" : type)
                .alarmLevel("MAJOR").confidence(0.96)
                .boxes("[{\"label\":\"" + (type == null ? "未戴安全帽" : type) + "\",\"confidence\":0.96,\"x\":0.25,\"y\":0.3,\"w\":0.15,\"h\":0.3}]")
                .build());
        return Result.ok("模拟违章已推送");
    }
}
