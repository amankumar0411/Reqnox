package com.reqnox.environment.dto;

import com.reqnox.environment.entity.Environment;
import com.reqnox.environment.entity.EnvironmentType;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(description = "Environment details")
public record EnvironmentResponse(
    UUID id,
    UUID workspaceId,
    String name,
    EnvironmentType envType,
    String description,
    List<EnvironmentVariableResponse> variables,
    Instant createdAt,
    Instant updatedAt
) {
    public static EnvironmentResponse from(Environment env) {
        return new EnvironmentResponse(
            env.getId(),
            env.getWorkspace().getId(),
            env.getName(),
            env.getEnvType(),
            env.getDescription(),
            env.getVariables().stream().map(EnvironmentVariableResponse::from).toList(),
            env.getCreatedAt(),
            env.getUpdatedAt()
        );
    }
}
