package com.reqnox.notification.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.notification.dto.NotificationInboxResponse;
import com.reqnox.notification.dto.NotificationResponse;
import com.reqnox.notification.service.NotificationOutboxService;
import com.reqnox.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Notifications", description = "In-app notifications inbox and read state management")
public class NotificationController {

    private final NotificationOutboxService outboxService;

    @GetMapping
    @Operation(summary = "Get paginated notifications and unread count")
    public ResponseEntity<ApiResponse<NotificationInboxResponse>> listNotifications(
        Authentication authentication,
        @RequestParam(defaultValue = "false") boolean unreadOnly,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(outboxService.getInbox(userId, unreadOnly, pageable)));
    }

    @PatchMapping("/{id}/read")
    @Operation(summary = "Mark a notification as read")
    public ResponseEntity<ApiResponse<NotificationResponse>> markRead(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok("Notification marked as read", outboxService.markAsRead(id, userId)));
    }

    @PostMapping("/read-all")
    @Operation(summary = "Mark all notifications as read")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> markAllRead(Authentication authentication) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        int updated = outboxService.markAllAsRead(userId);
        return ResponseEntity.ok(ApiResponse.ok("All notifications marked as read", Map.of("updatedCount", updated)));
    }
}
