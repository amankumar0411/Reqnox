package com.reqnox.auth;

import com.reqnox.auth.entity.ClientType;
import com.reqnox.auth.entity.RefreshToken;
import com.reqnox.auth.repository.RefreshTokenRepository;
import com.reqnox.auth.service.RefreshTokenService;
import com.reqnox.exception.AccountDisabledException;
import com.reqnox.exception.InvalidTokenException;
import com.reqnox.security.JwtService;
import com.reqnox.user.entity.AccountStatus;
import com.reqnox.user.entity.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {

    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private JwtService jwtService;

    @InjectMocks
    private RefreshTokenService refreshTokenService;

    @Test
    void rotateShouldRevokeOldTokenAndIssueReplacement() {
        User user = activeUser();
        RefreshToken existing = RefreshToken.builder()
            .id(UUID.randomUUID())
            .user(user)
            .tokenHash("old-hash")
            .clientType(ClientType.EXTENSION)
            .expiresAt(Instant.now().plusSeconds(3600))
            .revoked(false)
            .build();

        when(jwtService.hashToken("old-raw")).thenReturn("old-hash");
        when(refreshTokenRepository.findByTokenHash("old-hash")).thenReturn(Optional.of(existing));
        when(jwtService.generateOpaqueToken()).thenReturn("new-raw");
        when(jwtService.hashToken("new-raw")).thenReturn("new-hash");
        when(jwtService.getRefreshTokenExpirationSeconds()).thenReturn(604800L);

        RefreshTokenService.RotatedRefreshToken rotated = refreshTokenService.rotateRefreshToken("old-raw");

        assertThat(rotated.refreshToken()).isEqualTo("new-raw");
        assertThat(existing.isRevoked()).isTrue();
        assertThat(existing.getReplacedByTokenHash()).isEqualTo("new-hash");
    }

    @Test
    void reuseOfRevokedTokenShouldRevokeAllActiveTokensForUser() {
        User user = activeUser();
        RefreshToken reused = RefreshToken.builder()
            .id(UUID.randomUUID())
            .user(user)
            .tokenHash("reused-hash")
            .expiresAt(Instant.now().plusSeconds(3600))
            .revoked(true)
            .build();

        when(jwtService.hashToken("reused-raw")).thenReturn("reused-hash");
        when(refreshTokenRepository.findByTokenHash("reused-hash")).thenReturn(Optional.of(reused));

        assertThatThrownBy(() -> refreshTokenService.rotateRefreshToken("reused-raw"))
            .isInstanceOf(InvalidTokenException.class);

        verify(refreshTokenRepository).revokeAllActiveByUserId(eq(user.getId()), any(Instant.class));
    }

    @Test
    void expiredOrDisabledUserTokenShouldBeRejected() {
        User disabled = User.builder().id(UUID.randomUUID()).accountStatus(AccountStatus.DISABLED).build();
        RefreshToken token = RefreshToken.builder()
            .id(UUID.randomUUID())
            .user(disabled)
            .tokenHash("hash")
            .expiresAt(Instant.now().plusSeconds(3600))
            .revoked(false)
            .build();

        when(jwtService.hashToken("raw")).thenReturn("hash");
        when(refreshTokenRepository.findByTokenHash("hash")).thenReturn(Optional.of(token));

        assertThatThrownBy(() -> refreshTokenService.rotateRefreshToken("raw"))
            .isInstanceOf(AccountDisabledException.class);
    }

    private User activeUser() {
        return User.builder().id(UUID.randomUUID()).email("aman@reqnox.io").accountStatus(AccountStatus.ACTIVE).build();
    }
}
