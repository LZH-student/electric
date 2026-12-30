package com.power.safety.video.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.exception.BusinessException;
import com.power.safety.common.model.Camera;
import com.power.safety.video.mapper.CameraMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.List;

/** 现场视频流接入服务 — 点位台账管理 */
@Service
@RequiredArgsConstructor
public class CameraService {
    private final CameraMapper mapper;

    public List<Camera> list(String keyword, String area, Integer online) {
        LambdaQueryWrapper<Camera> q = new LambdaQueryWrapper<>();
        if (keyword != null && !keyword.isBlank())
            q.and(x -> x.like(Camera::getName, keyword).or().like(Camera::getCode, keyword));
        if (area != null && !area.isBlank()) q.eq(Camera::getArea, area);
        if (online != null) q.eq(Camera::getOnline, online);
        return mapper.selectList(q.orderByAsc(Camera::getId));
    }
    public Camera getById(Long id) { return mapper.selectById(id); }
    public Camera create(Camera camera) {
        if (camera.getCode() == null || camera.getCode().isBlank())
            throw new BusinessException("点位编号不能为空");
        if (camera.getName() == null || camera.getName().isBlank())
            throw new BusinessException("点位名称不能为空");
        if (camera.getOnline() == null) camera.setOnline(1);
        if (camera.getAiEnabled() == null) camera.setAiEnabled(1);
        if (camera.getQuality() == null) camera.setQuality("正常");
        camera.setLastOnline(LocalDateTime.now());
        camera.setCreatedAt(LocalDateTime.now());
        mapper.insert(camera);
        return camera;
    }
    public void update(Long id, Camera camera) {
        camera.setId(id);
        mapper.updateById(camera);
    }
    public void delete(Long id) { mapper.deleteById(id); }
    public void heartbeat(Long id) {
        Camera c = mapper.selectById(id);
        if (c == null) throw new BusinessException("点位不存在: " + id);
        c.setOnline(1);
        c.setLastOnline(LocalDateTime.now());
        mapper.updateById(c);
    }
}
