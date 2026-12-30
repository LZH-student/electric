package com.power.safety.user.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.power.safety.common.model.Result;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

/** 认证与授权拦截器 — JWT + @RequireRole → ThreadLocal */
@Slf4j
@Component
public class AuthInterceptor implements HandlerInterceptor {
    private static final List<String> WHITE_LIST = Arrays.asList(
            "/api/auth/login", "/api/ai/detections"
    );
    private final JwtUtil jwtUtil;
    private final ObjectMapper objectMapper;

    public AuthInterceptor(JwtUtil jwtUtil, ObjectMapper objectMapper) {
        this.jwtUtil = jwtUtil;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String path = request.getRequestURI();
        if (WHITE_LIST.stream().anyMatch(path::equals)) return true;

        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            writeUnauthorized(response, "未提供认证令牌");
            return false;
        }
        String token = authHeader.substring(7);
        LoginUser loginUser;
        try {
            if (jwtUtil.isExpired(token)) {
                writeUnauthorized(response, "令牌已过期，请重新登录");
                return false;
            }
            loginUser = LoginUser.builder()
                    .userId(jwtUtil.getUserId(token))
                    .role(jwtUtil.getRole(token))
                    .username(jwtUtil.getUsername(token))
                    .build();
        } catch (Exception e) {
            log.warn("JWT 解析失败: {}", e.getMessage());
            writeUnauthorized(response, "无效的认证令牌");
            return false;
        }
        LoginUser.set(loginUser);

        if (handler instanceof HandlerMethod hm) {
            RequireRole annotation = hm.getMethodAnnotation(RequireRole.class);
            if (annotation == null) annotation = hm.getBeanType().getAnnotation(RequireRole.class);
            if (annotation != null && !"ADMIN".equals(loginUser.getRole())) {
                boolean allowed = Arrays.asList(annotation.value()).contains(loginUser.getRole());
                if (!allowed) { writeForbidden(response, "无权限访问"); return false; }
            }
        }
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        LoginUser.clear();
    }

    private void writeUnauthorized(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(objectMapper.writeValueAsString(Result.fail(401, message)));
    }
    private void writeForbidden(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(objectMapper.writeValueAsString(Result.fail(403, message)));
    }
}
