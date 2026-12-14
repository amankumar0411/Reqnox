package com.reqnox.request.dto;

import com.reqnox.request.entity.AssertionType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Schema(description = "Declarative response assertion")
public record AssertionDto(
    @NotNull(message = "Assertion type is required")
    AssertionType assertionType,

    @Size(max = 255)
    String target,

    @Size(max = 1024)
    String expectedValue,

    Boolean enabled
) {
}
