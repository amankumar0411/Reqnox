package com.reqnox.analytics.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.Map;

@Schema(description = "Aggregated request execution and latency summary")
public record AnalyticsSummaryResponse(
    long totalRequests,
    long successfulRequests,
    long failedRequests,
    double successRatePercentage,
    double errorRatePercentage,
    double averageResponseTimeMs,
    long minResponseTimeMs,
    long maxResponseTimeMs,
    long p50ResponseTimeMs,
    long p95ResponseTimeMs,
    long p99ResponseTimeMs,
    Map<String, Long> methodDistribution,
    Instant from,
    Instant to
) {
}
