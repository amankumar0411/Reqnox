package com.reqnox.settings.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.security.SecurityUtils;
import com.reqnox.settings.dto.UpdateUserSettingsRequest;
import com.reqnox.settings.dto.UserSettingsResponse;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/settings")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Settings", description = "User preferences for request execution and notifications")
public class UserSettingsController {

    private final UserService userService;
    private final UserSettingsService userSettingsService;

    @GetMapping
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    @Operation(summary = "Get current user settings")
    public ResponseEntity<ApiResponse<UserSettingsResponse>> getSettings(Authentication authentication) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        User user = userService.findEntityById(userId);
        return ResponseEntity.ok(ApiResponse.ok(userSettingsService.getOrCreateSettings(user)));
    }

    @PatchMapping
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    @Operation(summary = "Update current user settings")
    public ResponseEntity<ApiResponse<UserSettingsResponse>> updateSettings(
        Authentication authentication,
        @Valid @RequestBody UpdateUserSettingsRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        User user = userService.findEntityById(userId);
        return ResponseEntity.ok(
            ApiResponse.ok("Settings updated successfully", userSettingsService.updateSettings(user, request))
        );
    }
}
