package com.reqnox.environment.dto;

import com.reqnox.environment.entity.EnvironmentVariable;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

/**
 * Public environment variable view; masks secret values and never returns decrypted secrets.
 */
@Schema(description = "Environment variable summary")
public record EnvironmentVariableResponse(
    UUID id,
    String key,
    String value,
    boolean secret,
    boolean enabled,
    Instant createdAt,
    Instant updatedAt
) {
    private static final String MASKED_SECRET = "••••••••";

    public static EnvironmentVariableResponse from(EnvironmentVariable variable) {
        String displayValue = variable.isSecret() ? MASKED_SECRET : variable.getVarValue();
        return new EnvironmentVariableResponse(
            variable.getId(),
            variable.getVarKey(),
            displayValue,
            variable.isSecret(),
            variable.isEnabled(),
            variable.getCreatedAt(),
            variable.getUpdatedAt()
        );
    }
}
