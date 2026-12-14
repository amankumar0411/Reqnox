package com.reqnox.notification.dto;

import com.reqnox.alert.entity.ChannelType;
import com.reqnox.common.event.AlertEventType;
import com.reqnox.notification.entity.DeliveryStatus;
import com.reqnox.notification.entity.NotificationLog;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "Notification delivery attempt log")
public record NotificationLogResponse(
    UUID id,
    UUID channelId,
    ChannelType channelType,
    AlertEventType eventType,
    DeliveryStatus deliveryStatus,
    int attemptNumber,
    Integer responseCode,
    String errorMessage,
    Instant deliveredAt
) {
    public static NotificationLogResponse from(NotificationLog log) {
        return new NotificationLogResponse(
            log.getId(),
            log.getChannelId(),
            log.getChannelType(),
            log.getEventType(),
            log.getDeliveryStatus(),
            log.getAttemptNumber(),
            log.getResponseCode(),
            log.getErrorMessage(),
            log.getDeliveredAt()
        );
    }
}
