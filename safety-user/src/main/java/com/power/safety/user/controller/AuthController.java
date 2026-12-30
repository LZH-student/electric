package com.power.safety.user.controller;

import com.power.safety.common.model.Result;
import com.power.safety.common.model.SysUser;
import com.power.safety.user.dto.LoginRequest;
import com.power.safety.user.dto.LoginResult;
import com.power.safety.user.security.LoginUser;
import com.power.safety.user.service.SysUserService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

/** 认证接口 — 白名单登录 + 当前用户信息 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final SysUserService sysUserService;
    public AuthController(SysUserService sysUserService) { this.sysUserService = sysUserService; }

    @PostMapping("/login")
    public Result<LoginResult> login(@Valid @RequestBody LoginRequest request) {
        return Result.ok(sysUserService.login(request));
    }

    @GetMapping("/me")
    public Result<SysUser> me() {
        return Result.ok(sysUserService.getById(LoginUser.get().getUserId()));
    }
}
