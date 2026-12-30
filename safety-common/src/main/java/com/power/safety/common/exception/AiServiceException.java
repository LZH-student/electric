package com.power.safety.common.exception;

import lombok.Getter;

/** AI 服务异常 */
@Getter
public class AiServiceException extends RuntimeException {
    private final int code;
    public AiServiceException(int code, String message) { super(message); this.code = code; }
    public AiServiceException(String message) { this(503, message); }
}
