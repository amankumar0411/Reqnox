package com.reqnox.alert.controller;

import com.reqnox.alert.dto.AlertResponse;
import com.reqnox.alert.dto.CreateAlertRequest;
import com.reqnox.alert.dto.UpdateAlertRequest;
import com.reqnox.alert.service.AlertService;
import com.reqnox.common.dto.ApiResponse;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.notification.dto.NotificationLogResponse;
import com.reqnox.notification.service.NotificationDeliveryService;
import com.reqnox.notification.service.NotificationOutboxService;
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

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/alerts")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Alerts", description = "Email, Webhook, Discord, and In-App alert channels and delivery logs")
public class AlertController {

    private final AlertService alertService;
    private final NotificationOutboxService outboxService;

    @GetMapping
    @Operation(summary = "List configured alert channels and rules")
    public ResponseEntity<ApiResponse<List<AlertResponse>>> listAlerts(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(alertService.listAlerts(userId, workspaceId)));
    }

    @PostMapping
    @Operation(summary = "Create alert channel and routing rules")
    public ResponseEntity<ApiResponse<AlertResponse>> createAlert(
        Authentication authentication,
        @Valid @RequestBody CreateAlertRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Alert channel created successfully", alertService.createAlert(userId, request)));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update alert channel or rules")
    public ResponseEntity<ApiResponse<AlertResponse>> updateAlert(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody UpdateAlertRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(
            ApiResponse.ok("Alert channel updated successfully", alertService.updateAlert(id, userId, request))
        );
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete alert channel")
    public ResponseEntity<ApiResponse<Void>> deleteAlert(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        alertService.deleteAlert(id, userId);
        return ResponseEntity.ok(ApiResponse.message("Alert channel deleted successfully"));
    }

    @PostMapping("/{id}/test")
    @Operation(summary = "Send a test notification to this alert channel")
    public ResponseEntity<ApiResponse<NotificationDeliveryService.DeliveryOutcome>> testAlert(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        NotificationDeliveryService.DeliveryOutcome outcome = alertService.testAlert(id, userId);
        String message = outcome.success()
            ? "Test alert delivered successfully"
            : "Test alert delivery failed: " + outcome.errorMessage();
        return ResponseEntity.ok(ApiResponse.ok(message, outcome));
    }

    @GetMapping("/logs")
    @Operation(summary = "List notification delivery history logs")
    public ResponseEntity<ApiResponse<PagedResponse<NotificationLogResponse>>> getDeliveryLogs(
        Authentication authentication,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(outboxService.listDeliveryLogs(userId, pageable)));
    }
}
