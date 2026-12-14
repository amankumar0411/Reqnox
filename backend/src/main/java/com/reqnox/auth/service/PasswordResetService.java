package com.reqnox.auth.service;

import com.reqnox.auth.entity.PasswordResetToken;
import com.reqnox.auth.repository.PasswordResetTokenRepository;
import com.reqnox.auth.repository.RefreshTokenRepository;
import com.reqnox.exception.InvalidTokenException;
import com.reqnox.user.entity.AccountStatus;
import com.reqnox.user.entity.User;
import com.reqnox.user.repository.UserRepository;
import com.reqnox.user.service.UserService;
import com.reqnox.util.HashUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * Handles forgot-password token generation, email dispatch, and single-use password reset.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PasswordResetService {

    private static final long RESET_EXPIRATION_SECONDS = 1800; // 30 minutes

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JavaMailSender mailSender;

    @Value("${reqnox.app.frontend-url:http://localhost:5173}")
    private String frontendUrl;

    @Value("${spring.mail.username:noreply@reqnox.io}")
    private String fromAddress;

    @Transactional
    public void initiateReset(String rawEmail) {
        String normalizedEmail = UserService.normalizeEmail(rawEmail);
        userRepository.findByEmailIgnoreCase(normalizedEmail).ifPresent(user -> {
            if (user.getAccountStatus() != AccountStatus.ACTIVE) {
                return;
            }
            Instant now = Instant.now();
            passwordResetTokenRepository.invalidateAllUnusedByUserId(user.getId(), now);

            String rawToken = HashUtils.generateOpaqueToken(32);
            PasswordResetToken resetToken = PasswordResetToken.builder()
                .user(user)
                .tokenHash(HashUtils.sha256Hex(rawToken))
                .expiresAt(now.plusSeconds(RESET_EXPIRATION_SECONDS))
                .used(false)
                .build();
            passwordResetTokenRepository.save(resetToken);

            sendResetEmail(user, rawToken);
        });
    }

    @Transactional(noRollbackFor = InvalidTokenException.class)
    public void completeReset(String rawToken, String newPassword) {
        String tokenHash = HashUtils.sha256Hex(rawToken);
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(tokenHash)
            .orElseThrow(() -> new InvalidTokenException("Invalid or expired password reset token"));

        Instant now = Instant.now();
        if (resetToken.isUsed() || resetToken.isExpired(now)) {
            throw new InvalidTokenException("Invalid or expired password reset token");
        }

        User user = resetToken.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        resetToken.setUsed(true);
        resetToken.setUsedAt(now);
        passwordResetTokenRepository.save(resetToken);

        refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now);
        log.info("Password reset completed and active sessions revoked for user {}", user.getId());
    }

    private void sendResetEmail(User user, String rawToken) {
        try {
            String effectiveFrom = (fromAddress == null || fromAddress.isBlank()) ? "noreply@reqnox.io" : fromAddress;
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(effectiveFrom);
            message.setTo(user.getEmail());
            message.setSubject("Reqnox Password Reset Request");
            message.setText(
                "Hello " + user.getFullName() + ",\n\n"
                    + "Use the link below within 30 minutes to reset your Reqnox password:\n"
                    + frontendUrl + "/reset-password?token=" + rawToken + "\n\n"
                    + "If you did not request this, you can safely ignore this email."
            );
            mailSender.send(message);
        } catch (MailException ex) {
            log.warn("Could not dispatch password reset email for user {}: {}", user.getId(), ex.getMessage());
        }
    }
}
