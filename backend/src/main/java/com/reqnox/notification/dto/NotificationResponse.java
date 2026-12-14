package com.reqnox.notification.dto;

import com.reqnox.common.event.AlertEventType;
import com.reqnox.notification.entity.Notification;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "In-app notification item")
public record NotificationResponse(
    UUID id,
    UUID workspaceId,
    UUID monitorId,
    UUID incidentId,
    AlertEventType eventType,
    String title,
    String message,
    boolean read,
    Instant readAt,
    Instant createdAt
) {
    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(
            n.getId(),
            n.getWorkspaceId(),
            n.getMonitorId(),
            n.getIncidentId(),
            n.getEventType(),
            n.getTitle(),
            n.getMessage(),
            n.isRead(),
            n.getReadAt(),
            n.getCreatedAt()
        );
    }
}
