package com.reqnox.user.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.security.SecurityUtils;
import com.reqnox.user.dto.ChangePasswordRequest;
import com.reqnox.user.dto.DeleteAccountRequest;
import com.reqnox.user.dto.UpdateProfileRequest;
import com.reqnox.user.dto.UserResponse;
import com.reqnox.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Users", description = "Current user profile and account lifecycle endpoints")
public class UserController {

    private final UserService userService;

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    @Operation(summary = "Get current user profile")
    public ResponseEntity<ApiResponse<UserResponse>> getCurrentUser(Authentication authentication) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(userService.getCurrentUser(userId)));
    }

    @PatchMapping("/me")
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    @Operation(summary = "Update current user profile")
    public ResponseEntity<ApiResponse<UserResponse>> updateProfile(
        Authentication authentication,
        @Valid @RequestBody UpdateProfileRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok("Profile updated successfully", userService.updateProfile(userId, request)));
    }

    @PutMapping("/me/password")
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    @Operation(summary = "Change current user password", description = "Updates password and revokes all active refresh tokens.")
    public ResponseEntity<ApiResponse<Void>> changePassword(
        Authentication authentication,
        @Valid @RequestBody ChangePasswordRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        userService.changePassword(userId, request);
        return ResponseEntity.ok(ApiResponse.message("Password updated successfully"));
    }

    @DeleteMapping("/me")
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    @Operation(summary = "Delete current user account")
    public ResponseEntity<ApiResponse<Void>> deleteAccount(
        Authentication authentication,
        @Valid @RequestBody DeleteAccountRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        userService.deleteAccount(userId, request);
        return ResponseEntity.ok(ApiResponse.message("Account deleted successfully"));
    }
}
