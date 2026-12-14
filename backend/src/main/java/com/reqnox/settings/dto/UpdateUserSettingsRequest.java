package com.reqnox.settings.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

@Schema(description = "Partial user settings update payload")
public record UpdateUserSettingsRequest(
    @Min(value = 500, message = "Default timeout must be at least 500 ms")
    @Max(value = 30000, message = "Default timeout must not exceed 30000 ms")
    Integer defaultTimeoutMs,

    Boolean followRedirects,

    Boolean saveResponseBody,

    Boolean emailNotificationsEnabled,

    Boolean inAppNotificationsEnabled,

    @Size(min = 1, max = 64, message = "Timezone must be between 1 and 64 characters")
    String timezone
) {
}
