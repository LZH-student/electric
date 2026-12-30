package com.power.safety.user.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.exception.BusinessException;
import com.power.safety.common.model.Result;
import com.power.safety.common.model.SysUser;
import com.power.safety.user.mapper.SysUserMapper;
import com.power.safety.user.security.LoginUser;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/** 用户与角色管理（仅管理员可维护） */
@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {
    private static final Set<String> ROLES = Set.of("ADMIN", "OWNER", "MANAGER", "SUPERVISOR", "REGULATOR", "WORKER");
    private final SysUserMapper mapper;

    @GetMapping
    public Result<List<SysUser>> list() {
        List<SysUser> users = mapper.selectList(new LambdaQueryWrapper<SysUser>().orderByAsc(SysUser::getId));
        users.forEach(u -> u.setPassword(null));
        return Result.ok(users);
    }

    @PostMapping
    public Result<SysUser> create(@RequestBody SysUser user) {
        requireAdmin();
        if (user.getUsername() == null || user.getUsername().isBlank()) throw new BusinessException("请填写登录账号");
        if (user.getPassword() == null || user.getPassword().length() < 6) throw new BusinessException("初始密码不少于 6 位");
        if (user.getRealName() == null || user.getRealName().isBlank()) throw new BusinessException("请填写姓名");
        if (user.getRole() == null || !ROLES.contains(user.getRole())) throw new BusinessException("角色不合法");
        Long exists = mapper.selectCount(new LambdaQueryWrapper<SysUser>().eq(SysUser::getUsername, user.getUsername()));
        if (exists != null && exists > 0) throw new BusinessException("登录账号已存在：" + user.getUsername());
        user.setId(null);
        user.setStatus(user.getStatus() == null ? 1 : user.getStatus());
        user.setCreatedAt(LocalDateTime.now());
        mapper.insert(user);
        user.setPassword(null);
        return Result.ok(user);
    }

    @PutMapping("/{id}")
    public Result<SysUser> update(@PathVariable Long id, @RequestBody SysUser user) {
        requireAdmin();
        SysUser db = mapper.selectById(id);
        if (db == null) throw new BusinessException("用户不存在");
        if (user.getRealName() != null && !user.getRealName().isBlank()) db.setRealName(user.getRealName());
        if (user.getRole() != null && ROLES.contains(user.getRole())) db.setRole(user.getRole());
        if (user.getPhone() != null) db.setPhone(user.getPhone());
        if (user.getTeamId() != null) db.setTeamId(user.getTeamId());
        if (user.getStatus() != null) db.setStatus(user.getStatus());
        if (user.getPassword() != null && !user.getPassword().isBlank()) {
            if (user.getPassword().length() < 6) throw new BusinessException("密码不少于 6 位");
            db.setPassword(user.getPassword());
        }
        db.setUpdatedAt(LocalDateTime.now());
        mapper.updateById(db);
        db.setPassword(null);
        return Result.ok(db);
    }

    @DeleteMapping("/{id}")
    public Result<String> delete(@PathVariable Long id) {
        requireAdmin();
        SysUser db = mapper.selectById(id);
        if (db == null) throw new BusinessException("用户不存在");
        if ("admin".equals(db.getUsername())) throw new BusinessException("内置超级管理员不可删除");
        if (LoginUser.get() != null && id.equals(LoginUser.get().getUserId())) throw new BusinessException("不能删除当前登录账号");
        mapper.deleteById(id);
        return Result.ok("用户已删除");
    }

    private void requireAdmin() {
        LoginUser cur = LoginUser.get();
        if (cur != null && !"ADMIN".equals(cur.getRole())) throw new BusinessException("仅系统管理员可维护用户");
    }
}
