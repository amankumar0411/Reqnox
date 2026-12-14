package com.reqnox.analytics.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;

@Schema(description = "Time-bucketed response time point for Recharts")
public record ResponseTimePointDto(
    Instant timestamp,
    String label,
    long count,
    long successCount,
    long errorCount,
    double avgResponseTimeMs,
    long minResponseTimeMs,
    long maxResponseTimeMs,
    long p95ResponseTimeMs
) {
}
