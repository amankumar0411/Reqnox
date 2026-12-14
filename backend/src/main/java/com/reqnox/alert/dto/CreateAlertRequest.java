package com.reqnox.alert.dto;

import com.reqnox.alert.entity.ChannelType;
import com.reqnox.common.event.AlertEventType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

@Schema(description = "Create alert channel and associated event rules")
public record CreateAlertRequest(
    UUID workspaceId,
    UUID monitorId,

    @NotBlank(message = "Alert name is required")
    @Size(min = 2, max = 120)
    String name,

    @NotNull(message = "Channel type is required")
    ChannelType channelType,

    @NotBlank(message = "Target destination (email or webhook URL) is required")
    @Size(max = 2048)
    String target,

    List<AlertEventType> eventTypes,

    @Min(0)
    @Max(86400)
    Integer cooldownSeconds,

    Boolean enabled
) {
}
