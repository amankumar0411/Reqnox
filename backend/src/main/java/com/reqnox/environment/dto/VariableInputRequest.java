package com.reqnox.environment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Create environment variable payload")
public record VariableInputRequest(
    @NotBlank(message = "Variable key is required")
    @Size(min = 1, max = 150)
    String key,

    String value,

    Boolean secret,

    Boolean enabled
) {
}
