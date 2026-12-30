package com.power.safety.common.enums;

/** 告警级别 */
public enum AlarmLevel {
    GENERAL("一般"), SERIOUS("严重"), MAJOR("重大");
    private final String label;
    AlarmLevel(String label) { this.label = label; }
    public String getLabel() { return label; }
    public static AlarmLevel of(String name) {
        for (AlarmLevel v : values()) if (v.name().equalsIgnoreCase(name) || v.label.equals(name)) return v;
        return SERIOUS;
    }
}
