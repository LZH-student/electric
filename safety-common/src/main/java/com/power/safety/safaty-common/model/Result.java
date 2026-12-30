package com.power.safety.common.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** 统一响应包装（仿照 power-repair-main） */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Result<T> {
    private int code;
    private String message;
    private T data;

    public static <T> Result<T> ok(T data) {
        return Result.<T>builder().code(200).message("success").data(data).build();
    }
    public static <T> Result<T> ok() { return ok(null); }
    public static <T> Result<T> fail(int code, String message) {
        return Result.<T>builder().code(code).message(message).build();
    }
    public static <T> Result<T> fail(String message) { return fail(500, message); }
}
