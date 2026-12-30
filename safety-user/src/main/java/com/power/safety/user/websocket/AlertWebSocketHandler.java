package com.power.safety.user.websocket;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import java.io.IOException;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;

/** 告警实时 WebSocket 推送 — 广播 ALERT / WORKORDER / ALERT_CONFIRM */
@Slf4j
@Component
public class AlertWebSocketHandler extends TextWebSocketHandler {
    private final Set<WebSocketSession> sessions = new CopyOnWriteArraySet<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        sessions.add(session);
        log.info("WebSocket 客户端连接: {}, 当前在线 {}", session.getId(), sessions.size());
    }
    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session);
        log.info("WebSocket 客户端断开: {}, 当前在线 {}", session.getId(), sessions.size());
    }
    /** 广播消息 */
    public void broadcast(String message) {
        TextMessage tm = new TextMessage(message);
        for (WebSocketSession s : sessions) {
            try {
                if (s.isOpen()) synchronized (s) { s.sendMessage(tm); }
            } catch (IOException e) {
                log.warn("推送失败: {}", e.getMessage());
                sessions.remove(s);
            }
        }
    }
}
