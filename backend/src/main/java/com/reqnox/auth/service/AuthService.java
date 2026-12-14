package com.reqnox.auth.service;

import com.reqnox.auth.dto.AuthResponse;
import com.reqnox.auth.dto.ForgotPasswordRequest;
import com.reqnox.auth.dto.LoginRequest;
import com.reqnox.auth.dto.RegisterRequest;
import com.reqnox.auth.dto.ResetPasswordRequest;
import com.reqnox.auth.entity.ClientType;
import com.reqnox.exception.DuplicateResourceException;
import com.reqnox.security.JwtService;
import com.reqnox.security.UserPrincipal;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.dto.UserResponse;
import com.reqnox.user.entity.AccountStatus;
import com.reqnox.user.entity.RoleEntity;
import com.reqnox.user.entity.RoleName;
import com.reqnox.user.entity.User;
import com.reqnox.user.repository.RoleRepository;
import com.reqnox.user.repository.UserRepository;
import com.reqnox.user.service.UserService;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.UUID;

/**
 * Orchestrates user registration, login, refresh token rotation, logout, and password recovery.
 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserService userService;
    private final UserSettingsService userSettingsService;
    private final WorkspaceService workspaceService;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final PasswordResetService passwordResetService;

    @Transactional
    public AuthSessionResult register(RegisterRequest request, ClientType resolvedClientType) {
        String normalizedEmail = UserService.normalizeEmail(request.email());
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new DuplicateResourceException("EMAIL_ALREADY_EXISTS", "An account with this email already exists");
        }

        RoleEntity userRole = roleRepository.findByName(RoleName.USER)
            .orElseThrow(() -> new IllegalStateException("Default USER role is missing from database"));

        User user = User.builder()
            .fullName(request.fullName().trim())
            .email(normalizedEmail)
            .passwordHash(passwordEncoder.encode(request.password()))
            .accountStatus(AccountStatus.ACTIVE)
            .roles(Set.of(userRole))
            .build();

        try {
            User savedUser = userRepository.saveAndFlush(user);
            userSettingsService.createDefaultsForUser(savedUser);
            workspaceService.createDefaultPersonalWorkspace(savedUser);
            return issueSession(savedUser, resolvedClientType);
        } catch (DataIntegrityViolationException ex) {
            throw new DuplicateResourceException("EMAIL_ALREADY_EXISTS", "An account with this email already exists");
        }
    }

    @Transactional
    public AuthSessionResult login(LoginRequest request, ClientType resolvedClientType) {
        String normalizedEmail = UserService.normalizeEmail(request.email());
        Authentication authentication = authenticationManager.authenticate(
            new UsernamePasswordAuthenticationToken(normalizedEmail, request.password())
        );

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        User user = userService.findEntityWithRolesById(principal.getId());
        return issueSession(user, resolvedClientType);
    }

    public AuthSessionResult refresh(String rawRefreshToken) {
        RefreshTokenService.RotatedRefreshToken rotated = refreshTokenService.rotateRefreshToken(rawRefreshToken);
        User user = userService.findEntityWithRolesById(rotated.user().getId());
        String accessToken = jwtService.generateAccessToken(user);
        AuthResponse response = AuthResponse.bearer(
            accessToken,
            rotated.clientType() == ClientType.WEB ? null : rotated.refreshToken(),
            jwtService.getAccessTokenExpirationSeconds(),
            UserResponse.from(user)
        );
        return new AuthSessionResult(response, rotated.refreshToken(), rotated.clientType());
    }

    public void logout(String rawRefreshToken) {
        refreshTokenService.revokeRefreshToken(rawRefreshToken);
    }

    public void logoutAll(UUID userId) {
        refreshTokenService.revokeAllForUser(userId);
    }

    public void forgotPassword(ForgotPasswordRequest request) {
        passwordResetService.initiateReset(request.email());
    }

    public void resetPassword(ResetPasswordRequest request) {
        passwordResetService.completeReset(request.token(), request.newPassword());
    }

    private AuthSessionResult issueSession(User user, ClientType clientType) {
        ClientType effectiveType = clientType != null ? clientType : ClientType.EXTENSION;
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefreshToken = refreshTokenService.createRefreshToken(user, effectiveType);
        AuthResponse response = AuthResponse.bearer(
            accessToken,
            effectiveType == ClientType.WEB ? null : rawRefreshToken,
            jwtService.getAccessTokenExpirationSeconds(),
            UserResponse.from(user)
        );
        return new AuthSessionResult(response, rawRefreshToken, effectiveType);
    }

    public record AuthSessionResult(AuthResponse response, String rawRefreshToken, ClientType clientType) {
    }
}
