package com.reqnox.execution.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.UUID;

@Schema(description = "Saved request execution options")
public record ExecuteSavedRequestDto(
    UUID environmentId,
    Boolean captureResponseBody
) {
}
