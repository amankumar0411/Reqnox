package com.reqnox.auth.service;

import com.reqnox.auth.entity.ClientType;
import com.reqnox.auth.entity.RefreshToken;
import com.reqnox.auth.repository.RefreshTokenRepository;
import com.reqnox.exception.AccountDisabledException;
import com.reqnox.exception.InvalidTokenException;
import com.reqnox.security.JwtService;
import com.reqnox.user.entity.AccountStatus;
import com.reqnox.user.entity.User;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

/**
 * Manages issuance, SHA-256 hashing, single-use rotation, reuse detection, and revocation of refresh tokens.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtService jwtService;

    @Transactional
    public String createRefreshToken(User user, ClientType clientType) {
        Instant now = Instant.now();
        String rawToken = jwtService.generateOpaqueToken();
        String tokenHash = jwtService.hashToken(rawToken);

        RefreshToken entity = RefreshToken.builder()
            .user(user)
            .tokenHash(tokenHash)
            .clientType(clientType != null ? clientType : ClientType.EXTENSION)
            .expiresAt(now.plusSeconds(jwtService.getRefreshTokenExpirationSeconds()))
            .revoked(false)
            .build();

        refreshTokenRepository.save(entity);
        return rawToken;
    }

    @Transactional(noRollbackFor = {InvalidTokenException.class, AccountDisabledException.class})
    public RotatedRefreshToken rotateRefreshToken(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new InvalidTokenException("Refresh token is required");
        }
        String incomingHash = jwtService.hashToken(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(incomingHash)
            .orElseThrow(() -> new InvalidTokenException("Invalid refresh token"));

        Instant now = Instant.now();
        User user = existing.getUser();

        if (existing.isRevoked()) {
            log.warn("Refresh token reuse detected for user {}. Revoking all active tokens.", user.getId());
            refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now);
            throw new InvalidTokenException("Refresh token has been revoked");
        }

        if (existing.isExpired(now)) {
            existing.revoke(now, null);
            refreshTokenRepository.save(existing);
            throw new InvalidTokenException("Refresh token has expired");
        }

        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            existing.revoke(now, null);
            refreshTokenRepository.save(existing);
            throw new AccountDisabledException("User account is not active");
        }

        String nextRawToken = jwtService.generateOpaqueToken();
        String nextHash = jwtService.hashToken(nextRawToken);

        existing.revoke(now, nextHash);
        refreshTokenRepository.save(existing);

        RefreshToken replacement = RefreshToken.builder()
            .user(user)
            .tokenHash(nextHash)
            .clientType(existing.getClientType())
            .expiresAt(now.plusSeconds(jwtService.getRefreshTokenExpirationSeconds()))
            .revoked(false)
            .build();
        refreshTokenRepository.save(replacement);

        return new RotatedRefreshToken(user, nextRawToken, existing.getClientType());
    }

    @Transactional
    public void revokeRefreshToken(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String tokenHash = jwtService.hashToken(rawRefreshToken);
        refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(token -> {
            if (!token.isRevoked()) {
                token.revoke(Instant.now(), null);
                refreshTokenRepository.save(token);
            }
        });
    }

    @Transactional
    public void revokeAllForUser(UUID userId) {
        refreshTokenRepository.revokeAllActiveByUserId(userId, Instant.now());
    }

    public record RotatedRefreshToken(User user, String refreshToken, ClientType clientType) {
    }
}
