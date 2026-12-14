package com.reqnox.auth.controller;

import com.reqnox.auth.dto.AuthResponse;
import com.reqnox.auth.dto.ForgotPasswordRequest;
import com.reqnox.auth.dto.LoginRequest;
import com.reqnox.auth.dto.RefreshTokenRequest;
import com.reqnox.auth.dto.RegisterRequest;
import com.reqnox.auth.dto.ResetPasswordRequest;
import com.reqnox.auth.entity.ClientType;
import com.reqnox.auth.service.AuthService;
import com.reqnox.common.dto.ApiResponse;
import com.reqnox.exception.InvalidTokenException;
import com.reqnox.security.JwtService;
import com.reqnox.security.SecurityUtils;
import com.reqnox.util.HashUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.UUID;

/**
 * REST controller handling registration, login, token rotation, logout, and password recovery.
 */
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "JWT authentication, refresh token rotation, and password recovery")
public class AuthController {

    public static final String REFRESH_COOKIE_NAME = "reqnox_refresh_token";
    public static final String XSRF_COOKIE_NAME = "XSRF-TOKEN";
    public static final String XSRF_HEADER_NAME = "X-XSRF-TOKEN";

    private final AuthService authService;
    private final JwtService jwtService;

    @Value("${reqnox.security.cookie.secure:false}")
    private boolean cookieSecure;

    @Value("${reqnox.security.cookie.same-site:Lax}")
    private String cookieSameSite;

    @PostMapping("/register")
    @Operation(summary = "Register a new user account")
    public ResponseEntity<ApiResponse<AuthResponse>> register(
        @Valid @RequestBody RegisterRequest request,
        @RequestHeader(value = "X-Client-Type", required = false) ClientType headerClientType,
        HttpServletResponse httpResponse
    ) {
        ClientType clientType = resolveClientType(request.clientType(), headerClientType);
        AuthService.AuthSessionResult result = authService.register(request, clientType);
        applyWebCookiesIfNeeded(result, httpResponse);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Account registered successfully", result.response()));
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate user and issue tokens")
    public ResponseEntity<ApiResponse<AuthResponse>> login(
        @Valid @RequestBody LoginRequest request,
        @RequestHeader(value = "X-Client-Type", required = false) ClientType headerClientType,
        HttpServletResponse httpResponse
    ) {
        ClientType clientType = resolveClientType(request.clientType(), headerClientType);
        AuthService.AuthSessionResult result = authService.login(request, clientType);
        applyWebCookiesIfNeeded(result, httpResponse);
        return ResponseEntity.ok(ApiResponse.ok("Login successful", result.response()));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate refresh token and issue a fresh access token")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(
        @RequestBody(required = false) RefreshTokenRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        String rawRefreshToken = resolveRefreshToken(request, httpRequest, true);
        AuthService.AuthSessionResult result = authService.refresh(rawRefreshToken);
        applyWebCookiesIfNeeded(result, httpResponse);
        return ResponseEntity.ok(ApiResponse.ok("Token refreshed successfully", result.response()));
    }

    @PostMapping("/logout")
    @Operation(summary = "Logout current session and revoke refresh token")
    public ResponseEntity<ApiResponse<Void>> logout(
        @RequestBody(required = false) RefreshTokenRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        String rawRefreshToken = resolveRefreshTokenOptional(request, httpRequest, true);
        if (rawRefreshToken != null) {
            authService.logout(rawRefreshToken);
        }
        clearWebCookies(httpResponse);
        return ResponseEntity.ok(ApiResponse.message("Logged out successfully"));
    }

    @PostMapping("/logout-all")
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Revoke all active refresh tokens across all devices")
    public ResponseEntity<ApiResponse<Void>> logoutAll(
        Authentication authentication,
        HttpServletResponse httpResponse
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        authService.logoutAll(userId);
        clearWebCookies(httpResponse);
        return ResponseEntity.ok(ApiResponse.message("Logged out from all devices successfully"));
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Initiate password reset email")
    public ResponseEntity<ApiResponse<Void>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.forgotPassword(request);
        return ResponseEntity.ok(
            ApiResponse.message("If an account exists for that email, password reset instructions have been sent.")
        );
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Complete password reset using a single-use token")
    public ResponseEntity<ApiResponse<Void>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.ok(ApiResponse.message("Password has been reset successfully"));
    }

    private ClientType resolveClientType(ClientType bodyType, ClientType headerType) {
        if (bodyType != null) {
            return bodyType;
        }
        return headerType != null ? headerType : ClientType.EXTENSION;
    }

    private String resolveRefreshToken(
        RefreshTokenRequest request,
        HttpServletRequest httpRequest,
        boolean enforceCsrfForCookie
    ) {
        String token = resolveRefreshTokenOptional(request, httpRequest, enforceCsrfForCookie);
        if (token == null || token.isBlank()) {
            throw new InvalidTokenException("Refresh token is required");
        }
        return token;
    }

    private String resolveRefreshTokenOptional(
        RefreshTokenRequest request,
        HttpServletRequest httpRequest,
        boolean enforceCsrfForCookie
    ) {
        if (request != null && request.refreshToken() != null && !request.refreshToken().isBlank()) {
            return request.refreshToken();
        }
        String cookieToken = readCookie(httpRequest, REFRESH_COOKIE_NAME);
        if (cookieToken == null || cookieToken.isBlank()) {
            return null;
        }
        if (enforceCsrfForCookie) {
            String xsrfCookie = readCookie(httpRequest, XSRF_COOKIE_NAME);
            String xsrfHeader = httpRequest.getHeader(XSRF_HEADER_NAME);
            if (xsrfCookie == null || xsrfHeader == null || !xsrfCookie.equals(xsrfHeader)) {
                throw new AccessDeniedException("Missing or invalid CSRF token");
            }
        }
        return cookieToken;
    }

    private void applyWebCookiesIfNeeded(AuthService.AuthSessionResult result, HttpServletResponse response) {
        if (result.clientType() != ClientType.WEB) {
            return;
        }
        ResponseCookie refreshCookie = ResponseCookie.from(REFRESH_COOKIE_NAME, result.rawRefreshToken())
            .httpOnly(true)
            .secure(cookieSecure)
            .sameSite(cookieSameSite)
            .path("/api/v1/auth")
            .maxAge(jwtService.getRefreshTokenExpirationSeconds())
            .build();

        ResponseCookie xsrfCookie = ResponseCookie.from(XSRF_COOKIE_NAME, HashUtils.generateOpaqueToken(16))
            .httpOnly(false)
            .secure(cookieSecure)
            .sameSite(cookieSameSite)
            .path("/")
            .maxAge(jwtService.getRefreshTokenExpirationSeconds())
            .build();

        response.addHeader(HttpHeaders.SET_COOKIE, refreshCookie.toString());
        response.addHeader(HttpHeaders.SET_COOKIE, xsrfCookie.toString());
    }

    private void clearWebCookies(HttpServletResponse response) {
        ResponseCookie refreshCookie = ResponseCookie.from(REFRESH_COOKIE_NAME, "")
            .httpOnly(true)
            .secure(cookieSecure)
            .sameSite(cookieSameSite)
            .path("/api/v1/auth")
            .maxAge(0)
            .build();

        ResponseCookie xsrfCookie = ResponseCookie.from(XSRF_COOKIE_NAME, "")
            .httpOnly(false)
            .secure(cookieSecure)
            .sameSite(cookieSameSite)
            .path("/")
            .maxAge(0)
            .build();

        response.addHeader(HttpHeaders.SET_COOKIE, refreshCookie.toString());
        response.addHeader(HttpHeaders.SET_COOKIE, xsrfCookie.toString());
    }

    private String readCookie(HttpServletRequest request, String name) {
        if (request.getCookies() == null) {
            return null;
        }
        return Arrays.stream(request.getCookies())
            .filter(cookie -> name.equals(cookie.getName()))
            .map(Cookie::getValue)
            .findFirst()
            .orElse(null);
    }
}
