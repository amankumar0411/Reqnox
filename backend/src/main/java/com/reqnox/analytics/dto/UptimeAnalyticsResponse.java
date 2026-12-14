package com.reqnox.analytics.dto;

import com.reqnox.monitor.entity.MonitorStatus;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(description = "Monitor uptime and downtime summary")
public record UptimeAnalyticsResponse(
    double overallUptimePercentage,
    boolean hasObservations,
    long totalMonitorChecks,
    long successfulChecks,
    long failedChecks,
    long totalDowntimeSeconds,
    List<MonitorUptimeItemDto> monitors,
    Instant from,
    Instant to
) {
    @Schema(description = "Per-monitor uptime breakdown")
    public record MonitorUptimeItemDto(
        UUID monitorId,
        String monitorName,
        MonitorStatus status,
        long observedChecks,
        long successfulChecks,
        long failedChecks,
        Double uptimePercentage,
        long downtimeSeconds
    ) {
    }
}
