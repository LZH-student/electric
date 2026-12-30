package com.power.safety.user.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.power.safety.common.exception.BusinessException;
import com.power.safety.common.model.SysUser;
import com.power.safety.user.dto.LoginRequest;
import com.power.safety.user.dto.LoginResult;
import com.power.safety.user.mapper.SysUserMapper;
import com.power.safety.user.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** 用户认证服务 */
@Service
@RequiredArgsConstructor
public class SysUserService {
    private final SysUserMapper sysUserMapper;
    private final JwtUtil jwtUtil;

    public LoginResult login(LoginRequest request) {
        SysUser user = sysUserMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getUsername, request.getUsername()));
        if (user == null) throw new BusinessException("用户不存在: " + request.getUsername());
        if (user.getStatus() != null && user.getStatus() == 0) throw new BusinessException("账号已停用");
        if (!request.getPassword().equals(user.getPassword())) throw new BusinessException("密码错误");
        if (request.getRole() != null && !request.getRole().isBlank()
                && !request.getRole().equals(user.getRole())) {
            throw new BusinessException("身份类型与账号角色不匹配");
        }
        String token = jwtUtil.create(user.getId(), user.getRole(), user.getUsername());
        return LoginResult.builder()
                .token(token).userId(user.getId()).username(user.getUsername())
                .realName(user.getRealName()).role(user.getRole()).build();
    }

    public SysUser getById(Long id) { return sysUserMapper.selectById(id); }
}
