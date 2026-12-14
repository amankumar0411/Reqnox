package com.reqnox.analytics.controller;

import com.reqnox.analytics.dto.ActivityFeedResponse;
import com.reqnox.analytics.dto.AnalyticsSummaryResponse;
import com.reqnox.analytics.dto.DashboardOverviewResponse;
import com.reqnox.analytics.dto.ErrorDistributionDto;
import com.reqnox.analytics.dto.ResponseTimePointDto;
import com.reqnox.analytics.dto.StatusCodeCountDto;
import com.reqnox.analytics.dto.UptimeAnalyticsResponse;
import com.reqnox.analytics.service.AnalyticsService;
import com.reqnox.common.dto.ApiResponse;
import com.reqnox.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Analytics & Dashboard", description = "Aggregated latency percentiles, uptime, status codes, and dashboard feeds")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    @GetMapping("/dashboard/overview")
    @Operation(summary = "Get unified dashboard overview")
    public ResponseEntity<ApiResponse<DashboardOverviewResponse>> getDashboardOverview(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(defaultValue = "24h") String range,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            analyticsService.getDashboardOverview(userId, workspaceId, range, from, to)
        ));
    }

    @GetMapping("/analytics/summary")
    @Operation(summary = "Get request execution and latency percentile summary")
    public ResponseEntity<ApiResponse<AnalyticsSummaryResponse>> getSummary(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(defaultValue = "24h") String range,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            analyticsService.getSummary(userId, workspaceId, range, from, to)
        ));
    }

    @GetMapping("/analytics/response-times")
    @Operation(summary = "Get time-bucketed response time trends for charts")
    public ResponseEntity<ApiResponse<List<ResponseTimePointDto>>> getResponseTimes(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(defaultValue = "24h") String range,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            analyticsService.getResponseTimeTrend(userId, workspaceId, range, from, to)
        ));
    }

    @GetMapping("/analytics/status-codes")
    @Operation(summary = "Get HTTP status code distribution")
    public ResponseEntity<ApiResponse<List<StatusCodeCountDto>>> getStatusCodes(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(defaultValue = "24h") String range,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            analyticsService.getStatusCodeDistribution(userId, workspaceId, range, from, to)
        ));
    }

    @GetMapping("/analytics/uptime")
    @Operation(summary = "Get monitor uptime and downtime analytics")
    public ResponseEntity<ApiResponse<UptimeAnalyticsResponse>> getUptime(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(defaultValue = "24h") String range,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            analyticsService.getUptimeAnalytics(userId, workspaceId, range, from, to)
        ));
    }

    @GetMapping("/analytics/errors")
    @Operation(summary = "Get error category distribution")
    public ResponseEntity<ApiResponse<List<ErrorDistributionDto>>> getErrors(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(defaultValue = "24h") String range,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            analyticsService.getErrorDistribution(userId, workspaceId, range, from, to)
        ));
    }

    @GetMapping("/analytics/activity")
    @Operation(summary = "Get recent executions and incident activity")
    public ResponseEntity<ApiResponse<ActivityFeedResponse>> getActivity(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            analyticsService.getRecentActivity(userId, workspaceId)
        ));
    }
}
