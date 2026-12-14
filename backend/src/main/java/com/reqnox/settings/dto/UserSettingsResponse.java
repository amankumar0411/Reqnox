package com.reqnox.settings.dto;

import com.reqnox.settings.entity.UserSettings;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;

@Schema(description = "User preference settings")
public record UserSettingsResponse(
    int defaultTimeoutMs,
    boolean followRedirects,
    boolean saveResponseBody,
    boolean emailNotificationsEnabled,
    boolean inAppNotificationsEnabled,
    String timezone,
    Instant updatedAt
) {
    public static UserSettingsResponse from(UserSettings settings) {
        return new UserSettingsResponse(
            settings.getDefaultTimeoutMs(),
            settings.isFollowRedirects(),
            settings.isSaveResponseBody(),
            settings.isEmailNotificationsEnabled(),
            settings.isInAppNotificationsEnabled(),
            settings.getTimezone(),
            settings.getUpdatedAt()
        );
    }
}
