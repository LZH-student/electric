package com.power.safety.dashboard.service;

import com.power.safety.common.event.ViolationDetectedEvent;
import com.power.safety.video.mapper.CameraMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Random;

/** AI 违章识别模拟器 — 定时从在线点位生成违章事件，形成完整演示闭环 */
@Slf4j
@Service
@RequiredArgsConstructor
public class VideoSimulatorService {
    private static final String[] TYPES = {"未戴安全帽","未穿反光衣","高处未系安全带","违规动火/吸烟","越界进入带电区域","作业中使用手机"};
    private final CameraMapper cameraMapper;
    private final ApplicationEventPublisher publisher;
    @Value("${video.simulator.enabled:true}") private boolean enabled;
    private final Random random = new Random();

    @Scheduled(fixedDelayString = "${video.simulator.interval-ms:9000}")
    public void simulate() {
        if (!enabled) return;
        List<com.power.safety.common.model.Camera> cameras = cameraMapper.selectList(null);
        if (cameras == null || cameras.isEmpty()) return;
        var camera = cameras.get(random.nextInt(cameras.size()));
        if (Integer.valueOf(0).equals(camera.getOnline())) return;
        String type = camera.getDemoViolation() != null && !camera.getDemoViolation().isBlank()
                ? camera.getDemoViolation() : TYPES[random.nextInt(TYPES.length)];
        String level = switch (type) {
            case "未戴安全帽","高处未系安全带","越界进入带电区域","违规动火/吸烟" -> "MAJOR";
            case "未穿反光衣" -> "SERIOUS";
            default -> "GENERAL";
        };
        double conf = 0.86 + random.nextDouble() * 0.12;
        publisher.publishEvent(ViolationDetectedEvent.builder()
                .cameraId(camera.getId()).cameraName(camera.getName()).area(camera.getArea())
                .violationType(type).alarmLevel(level).confidence(conf)
                .boxes("[{\"label\":\"" + type + "\",\"confidence\":" + String.format("%.2f", conf)
                        + ",\"x\":0.25,\"y\":0.30,\"w\":0.16,\"h\":0.30}]")
                .build());
        log.debug("模拟违章: {} / {}", camera.getName(), type);
    }
}
