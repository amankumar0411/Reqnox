package com.reqnox.environment.dto;

import com.reqnox.environment.entity.EnvironmentType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

@Schema(description = "Create environment request")
public record CreateEnvironmentRequest(
    UUID workspaceId,

    @NotBlank(message = "Environment name is required")
    @Size(min = 1, max = 120, message = "Name must be between 1 and 120 characters")
    String name,

    EnvironmentType envType,

    @Size(max = 500)
    String description,

    @Valid
    List<VariableInputRequest> variables
) {
}
