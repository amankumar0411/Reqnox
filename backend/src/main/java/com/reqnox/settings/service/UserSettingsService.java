package com.reqnox.settings.service;

import com.reqnox.exception.BadRequestException;
import com.reqnox.settings.dto.UpdateUserSettingsRequest;
import com.reqnox.settings.dto.UserSettingsResponse;
import com.reqnox.settings.entity.UserSettings;
import com.reqnox.settings.repository.UserSettingsRepository;
import com.reqnox.user.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZoneId;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserSettingsService {

    private final UserSettingsRepository userSettingsRepository;

    @Transactional
    public UserSettings createDefaultsForUser(User user) {
        UserSettings settings = UserSettings.builder()
            .user(user)
            .defaultTimeoutMs(10000)
            .followRedirects(true)
            .saveResponseBody(false)
            .emailNotificationsEnabled(true)
            .inAppNotificationsEnabled(true)
            .timezone("UTC")
            .build();
        return userSettingsRepository.save(settings);
    }

    @Transactional
    public UserSettingsResponse getOrCreateSettings(User user) {
        UserSettings settings = userSettingsRepository.findByUserId(user.getId())
            .orElseGet(() -> createDefaultsForUser(user));
        return UserSettingsResponse.from(settings);
    }

    @Transactional(readOnly = true)
    public UserSettings getSettingsEntity(UUID userId) {
        return userSettingsRepository.findByUserId(userId).orElse(null);
    }

    @Transactional
    public UserSettingsResponse updateSettings(User user, UpdateUserSettingsRequest request) {
        UserSettings settings = userSettingsRepository.findByUserId(user.getId())
            .orElseGet(() -> createDefaultsForUser(user));

        if (request.defaultTimeoutMs() != null) {
            settings.setDefaultTimeoutMs(request.defaultTimeoutMs());
        }
        if (request.followRedirects() != null) {
            settings.setFollowRedirects(request.followRedirects());
        }
        if (request.saveResponseBody() != null) {
            settings.setSaveResponseBody(request.saveResponseBody());
        }
        if (request.emailNotificationsEnabled() != null) {
            settings.setEmailNotificationsEnabled(request.emailNotificationsEnabled());
        }
        if (request.inAppNotificationsEnabled() != null) {
            settings.setInAppNotificationsEnabled(request.inAppNotificationsEnabled());
        }
        if (request.timezone() != null) {
            String trimmedZone = request.timezone().trim();
            try {
                ZoneId.of(trimmedZone);
            } catch (Exception ex) {
                throw new BadRequestException("INVALID_TIMEZONE", "Invalid IANA timezone: " + trimmedZone);
            }
            settings.setTimezone(trimmedZone);
        }

        return UserSettingsResponse.from(userSettingsRepository.save(settings));
    }
}
