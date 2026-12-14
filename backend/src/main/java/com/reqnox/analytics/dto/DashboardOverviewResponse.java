package com.reqnox.analytics.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "Dashboard overview snapshot")
public record DashboardOverviewResponse(
    AnalyticsSummaryResponse summary,
    long totalMonitors,
    long healthyMonitors,
    long degradedMonitors,
    long unhealthyMonitors,
    long pausedMonitors,
    long unknownMonitors,
    long activeIncidents,
    double monitorAvailabilityPercentage,
    List<ResponseTimePointDto> responseTimeTrend,
    List<StatusCodeCountDto> statusCodeDistribution,
    ActivityFeedResponse recentActivity
) {
}
