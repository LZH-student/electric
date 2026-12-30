package com.power.safety.user.security;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** 当前登录用户 — 存入 ThreadLocal，一个请求一个线程 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LoginUser {
    private static final ThreadLocal<LoginUser> HOLDER = new ThreadLocal<>();
    private Long userId;
    private String role;
    private String username;
    private String realName;

    public static void set(LoginUser user) { HOLDER.set(user); }
    public static LoginUser get() { return HOLDER.get(); }
    public static void clear() { HOLDER.remove(); }
}
