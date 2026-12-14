package com.reqnox.alert.dto;

import com.reqnox.alert.entity.AlertChannel;
import com.reqnox.alert.entity.AlertRule;
import com.reqnox.alert.entity.ChannelType;
import com.reqnox.common.event.AlertEventType;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(description = "Configured alert channel and active event rules")
public record AlertResponse(
    UUID id,
    UUID workspaceId,
    UUID monitorId,
    String name,
    ChannelType channelType,
    String targetPreview,
    boolean enabled,
    int cooldownSeconds,
    List<AlertEventType> eventTypes,
    Instant createdAt,
    Instant updatedAt
) {
    public static AlertResponse from(AlertChannel channel, List<AlertRule> rules) {
        UUID monitorId = rules.stream()
            .map(AlertRule::getMonitorId)
            .filter(java.util.Objects::nonNull)
            .findFirst()
            .orElse(null);
        int cooldown = rules.isEmpty() ? 300 : rules.get(0).getCooldownSeconds();
        List<AlertEventType> events = rules.stream()
            .map(AlertRule::getEventType)
            .distinct()
            .toList();
        return new AlertResponse(
            channel.getId(),
            channel.getWorkspace().getId(),
            monitorId,
            channel.getName(),
            channel.getChannelType(),
            channel.getTargetPreview(),
            channel.isEnabled(),
            cooldown,
            events,
            channel.getCreatedAt(),
            channel.getUpdatedAt()
        );
    }
}
