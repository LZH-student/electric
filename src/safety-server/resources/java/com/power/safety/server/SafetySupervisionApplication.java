package com.power.safety;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/** 电力施工现场AI安全监管平台 - 启动类 */
@SpringBootApplication(scanBasePackages = "com.power.safety")
@EnableScheduling
public class SafetySupervisionApplication {
    public static void main(String[] args) {
        SpringApplication.run(SafetySupervisionApplication.class, args);
    }
}
