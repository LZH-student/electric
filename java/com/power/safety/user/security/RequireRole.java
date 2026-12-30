package com.power.safety.user.security;

import java.lang.annotation.*;

/** 权限注解 — 标注在 Controller 方法/类上，声明允许的角色 */
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)
public @interface RequireRole {
    String[] value();
}
