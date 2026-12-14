package com.reqnox.monitor.dto;

import com.reqnox.monitor.entity.MonitorStatus;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "Aggregated monitor reliability and latency statistics")
public record MonitorStatsResponse(
    UUID monitorId,
    MonitorStatus currentStatus,
    long totalChecks,
    long successfulChecks,
    long failedChecks,
    double uptimePercentage,
    double averageResponseTimeMs,
    long minResponseTimeMs,
    long maxResponseTimeMs,
    long p95ResponseTimeMs,
    Instant from,
    Instant to
) {
}
