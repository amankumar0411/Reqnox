package com.reqnox.environment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

@Schema(description = "Update environment variable payload")
public record UpdateVariableRequest(
    @Size(min = 1, max = 150)
    String key,

    String value,

    Boolean secret,

    Boolean enabled
) {
}
