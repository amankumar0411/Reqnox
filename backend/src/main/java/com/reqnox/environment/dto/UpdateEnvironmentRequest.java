package com.reqnox.environment.dto;

import com.reqnox.environment.entity.EnvironmentType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

@Schema(description = "Update environment metadata request")
public record UpdateEnvironmentRequest(
    @Size(min = 1, max = 120)
    String name,

    EnvironmentType envType,

    @Size(max = 500)
    String description
) {
}
