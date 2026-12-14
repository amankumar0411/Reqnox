package com.reqnox.security;

import com.reqnox.config.SecurityConfig;
import com.reqnox.user.entity.AccountStatus;
import com.reqnox.user.entity.RoleEntity;
import com.reqnox.user.entity.RoleName;
import com.reqnox.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtException;

import javax.crypto.SecretKey;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private JwtService jwtService;
    private JwtProperties jwtProperties;

    @BeforeEach
    void setUp() {
        jwtProperties = new JwtProperties();
        jwtProperties.setSecret("unit-test-secret-key-at-least-32-bytes-long-123456");
        jwtProperties.setIssuer("reqnox-api-unit");
        jwtProperties.setAudience("reqnox-clients");
        jwtProperties.setAccessTokenExpirationSeconds(900);
        jwtProperties.setRefreshTokenExpirationSeconds(604800);

        SecurityConfig securityConfig = new SecurityConfig();
        SecretKey key = securityConfig.jwtSecretKey(jwtProperties);
        JwtEncoder encoder = securityConfig.jwtEncoder(key);
        JwtDecoder decoder = securityConfig.jwtDecoder(key, jwtProperties);

        jwtService = new JwtService(encoder, decoder, jwtProperties);
    }

    @Test
    void generateAndDecodeAccessTokenShouldIncludeExpectedClaims() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
            .id(userId)
            .fullName("Test User")
            .email("test@reqnox.io")
            .passwordHash("hashed")
            .accountStatus(AccountStatus.ACTIVE)
            .roles(Set.of(RoleEntity.builder().id(UUID.randomUUID()).name(RoleName.USER).build()))
            .build();

        String token = jwtService.generateAccessToken(user);
        Jwt decoded = jwtService.decodeToken(token);

        assertThat(decoded.getSubject()).isEqualTo(userId.toString());
        assertThat(decoded.getClaimAsString(JwtService.CLAIM_EMAIL)).isEqualTo("test@reqnox.io");
        assertThat(decoded.getClaimAsStringList(JwtService.CLAIM_ROLES)).containsExactly("USER");
        assertThat(decoded.getClaimAsString(JwtService.CLAIM_TOKEN_TYPE)).isEqualTo(JwtService.TOKEN_TYPE_ACCESS);
        assertThat(decoded.getClaimAsString("iss")).isEqualTo("reqnox-api-unit");
        assertThat(decoded.getAudience()).contains("reqnox-clients");
    }

    @Test
    void decodeTokenShouldRejectTamperedToken() {
        User user = User.builder()
            .id(UUID.randomUUID())
            .fullName("Test User")
            .email("test@reqnox.io")
            .passwordHash("hashed")
            .accountStatus(AccountStatus.ACTIVE)
            .roles(Set.of(RoleEntity.builder().id(UUID.randomUUID()).name(RoleName.USER).build()))
            .build();

        String token = jwtService.generateAccessToken(user);
        String tampered = token.substring(0, token.length() - 4) + "abcd";

        assertThatThrownBy(() -> jwtService.decodeToken(tampered))
            .isInstanceOf(JwtException.class);
    }

    @Test
    void decodeTokenShouldRejectWrongIssuerOrAudience() {
        JwtProperties otherProps = new JwtProperties();
        otherProps.setSecret(jwtProperties.getSecret());
        otherProps.setIssuer("wrong-issuer");
        otherProps.setAudience("wrong-audience");
        otherProps.setAccessTokenExpirationSeconds(900);

        SecurityConfig cfg = new SecurityConfig();
        SecretKey key = cfg.jwtSecretKey(otherProps);
        JwtService otherJwtService = new JwtService(cfg.jwtEncoder(key), cfg.jwtDecoder(key, otherProps), otherProps);

        User user = User.builder()
            .id(UUID.randomUUID())
            .email("test@reqnox.io")
            .roles(Set.of(RoleEntity.builder().id(UUID.randomUUID()).name(RoleName.USER).build()))
            .build();

        String foreignToken = otherJwtService.generateAccessToken(user);

        assertThatThrownBy(() -> jwtService.decodeToken(foreignToken))
            .isInstanceOf(JwtException.class);
    }
}
