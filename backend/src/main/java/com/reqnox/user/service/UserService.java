package com.reqnox.user.service;

import com.reqnox.auth.repository.RefreshTokenRepository;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.user.dto.ChangePasswordRequest;
import com.reqnox.user.dto.DeleteAccountRequest;
import com.reqnox.user.dto.UpdateProfileRequest;
import com.reqnox.user.dto.UserResponse;
import com.reqnox.user.entity.User;
import com.reqnox.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

/**
 * Manages authenticated user profile queries, updates, password rotation, and account deletion.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(UUID userId) {
        return UserResponse.from(findEntityWithRolesById(userId));
    }

    @Transactional
    public UserResponse updateProfile(UUID userId, UpdateProfileRequest request) {
        User user = findEntityWithRolesById(userId);
        user.setFullName(request.fullName().trim());
        User saved = userRepository.save(user);
        return UserResponse.from(saved);
    }

    @Transactional
    public void changePassword(UUID userId, ChangePasswordRequest request) {
        User user = findEntityWithRolesById(userId);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadCredentialsException("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokenRepository.revokeAllActiveByUserId(userId, Instant.now());
        log.info("Password changed and active sessions revoked for user {}", userId);
    }

    @Transactional
    public void deleteAccount(UUID userId, DeleteAccountRequest request) {
        User user = findEntityWithRolesById(userId);
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Password confirmation is incorrect");
        }
        refreshTokenRepository.revokeAllActiveByUserId(userId, Instant.now());
        userRepository.delete(user);
        log.info("User account deleted for user {}", userId);
    }

    @Transactional(readOnly = true)
    public User findEntityWithRolesById(UUID userId) {
        return userRepository.findWithRolesById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    @Transactional(readOnly = true)
    public User findEntityById(UUID userId) {
        return userRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    public static String normalizeEmail(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }
}
