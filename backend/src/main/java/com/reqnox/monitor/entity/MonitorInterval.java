package com.reqnox.monitor.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.reqnox.exception.BadRequestException;
import lombok.Getter;

import java.util.Arrays;

/**
 * Supported monitoring cadence intervals.
 */
@Getter
public enum MonitorInterval {
    ONE_MINUTE(60, "1m"),
    FIVE_MINUTES(300, "5m"),
    TEN_MINUTES(600, "10m"),
    FIFTEEN_MINUTES(900, "15m"),
    THIRTY_MINUTES(1800, "30m"),
    ONE_HOUR(3600, "1h"),
    TWENTY_FOUR_HOURS(86400, "24h");

    private final int seconds;
    private final String code;

    MonitorInterval(int seconds, String code) {
        this.seconds = seconds;
        this.code = code;
    }

    @JsonValue
    public String getCode() {
        return code;
    }

    @JsonCreator
    public static MonitorInterval fromValue(String value) {
        if (value == null) {
            return FIVE_MINUTES;
        }
        String trimmed = value.trim();
        return Arrays.stream(values())
            .filter(v -> v.code.equalsIgnoreCase(trimmed)
                || v.name().equalsIgnoreCase(trimmed)
                || String.valueOf(v.seconds).equals(trimmed))
            .findFirst()
            .orElseThrow(() -> new BadRequestException(
                "INVALID_MONITOR_INTERVAL",
                "Supported intervals: 1m, 5m, 10m, 15m, 30m, 1h, 24h"
            ));
    }

    public static MonitorInterval fromSeconds(int seconds) {
        return Arrays.stream(values())
            .filter(v -> v.seconds == seconds)
            .findFirst()
            .orElse(FIVE_MINUTES);
    }
}
