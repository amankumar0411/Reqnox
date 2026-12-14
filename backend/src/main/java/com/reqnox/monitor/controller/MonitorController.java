package com.reqnox.monitor.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.execution.dto.ExecutionHistoryDto;
import com.reqnox.execution.dto.ExecutionResponse;
import com.reqnox.monitor.dto.CreateMonitorRequest;
import com.reqnox.monitor.dto.MonitorResponse;
import com.reqnox.monitor.dto.MonitorStatsResponse;
import com.reqnox.monitor.dto.UpdateMonitorRequest;
import com.reqnox.monitor.entity.MonitorStatus;
import com.reqnox.monitor.service.MonitorExecutionService;
import com.reqnox.monitor.service.MonitorService;
import com.reqnox.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/monitors")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Monitors", description = "Automated API monitoring schedules, manual checks, history, and stats")
public class MonitorController {

    private final MonitorService monitorService;
    private final MonitorExecutionService monitorExecutionService;

    @GetMapping
    @Operation(summary = "List monitors")
    public ResponseEntity<ApiResponse<PagedResponse<MonitorResponse>>> listMonitors(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(required = false) MonitorStatus status,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(monitorService.listMonitors(userId, workspaceId, status, pageable)));
    }

    @PostMapping
    @Operation(summary = "Create automated API monitor")
    public ResponseEntity<ApiResponse<MonitorResponse>> createMonitor(
        Authentication authentication,
        @Valid @RequestBody CreateMonitorRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Monitor created successfully", monitorService.createMonitor(userId, request)));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get monitor details")
    public ResponseEntity<ApiResponse<MonitorResponse>> getMonitor(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(monitorService.getMonitor(id, userId)));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update monitor configuration")
    public ResponseEntity<ApiResponse<MonitorResponse>> updateMonitor(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody UpdateMonitorRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(
            ApiResponse.ok("Monitor updated successfully", monitorService.updateMonitor(id, userId, request))
        );
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete monitor")
    public ResponseEntity<ApiResponse<Void>> deleteMonitor(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        monitorService.deleteMonitor(id, userId);
        return ResponseEntity.ok(ApiResponse.message("Monitor deleted successfully"));
    }

    @PostMapping("/{id}/pause")
    @Operation(summary = "Pause automated monitor checks")
    public ResponseEntity<ApiResponse<MonitorResponse>> pauseMonitor(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok("Monitor paused", monitorService.pauseMonitor(id, userId)));
    }

    @PostMapping("/{id}/resume")
    @Operation(summary = "Resume automated monitor checks")
    public ResponseEntity<ApiResponse<MonitorResponse>> resumeMonitor(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok("Monitor resumed", monitorService.resumeMonitor(id, userId)));
    }

    @PostMapping("/{id}/run")
    @Operation(summary = "Run monitor check immediately")
    public ResponseEntity<ApiResponse<ExecutionResponse>> runMonitorNow(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            "Monitor check completed",
            monitorExecutionService.triggerManualRun(id, userId)
        ));
    }

    @GetMapping("/{id}/history")
    @Operation(summary = "Get paginated monitor execution history")
    public ResponseEntity<ApiResponse<PagedResponse<ExecutionHistoryDto>>> getHistory(
        Authentication authentication,
        @PathVariable UUID id,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(monitorService.getMonitorHistory(id, userId, pageable)));
    }

    @GetMapping("/{id}/stats")
    @Operation(summary = "Get monitor uptime and latency statistics")
    public ResponseEntity<ApiResponse<MonitorStatsResponse>> getStats(
        Authentication authentication,
        @PathVariable UUID id,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(monitorService.getMonitorStats(id, userId, from, to)));
    }
}
