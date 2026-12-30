package com.power.safety.video.controller;

import com.power.safety.common.model.Camera;
import com.power.safety.common.model.Result;
import com.power.safety.video.service.CameraService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/** 现场视频流接入接口 */
@RestController
@RequestMapping("/api/cameras")
@RequiredArgsConstructor
public class CameraController {
    private final CameraService service;

    @GetMapping
    public Result<List<Camera>> list(@RequestParam(required = false) String keyword,
                                     @RequestParam(required = false) String area,
                                     @RequestParam(required = false) Integer online) {
        return Result.ok(service.list(keyword, area, online));
    }
    @GetMapping("/{id}")
    public Result<Camera> detail(@PathVariable Long id) { return Result.ok(service.getById(id)); }
    @PostMapping
    public Result<Camera> create(@RequestBody Camera camera) { return Result.ok(service.create(camera)); }
    @PutMapping("/{id}")
    public Result<String> update(@PathVariable Long id, @RequestBody Camera camera) {
        service.update(id, camera);
        return Result.ok("点位已更新");
    }
    @DeleteMapping("/{id}")
    public Result<String> delete(@PathVariable Long id) {
        service.delete(id);
        return Result.ok("点位已删除");
    }
    @PostMapping("/{id}/heartbeat")
    public Result<String> heartbeat(@PathVariable Long id) {
        service.heartbeat(id);
        return Result.ok("心跳已更新");
    }
}
