package com.reqnox.alert.dto;

import com.reqnox.common.event.AlertEventType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

@Schema(description = "Update alert channel or rules")
public record UpdateAlertRequest(
    UUID monitorId,

    @Size(min = 2, max = 120)
    String name,

    @Size(max = 2048)
    String target,

    List<AlertEventType> eventTypes,

    @Min(0)
    @Max(86400)
    Integer cooldownSeconds,

    Boolean enabled
) {
}
