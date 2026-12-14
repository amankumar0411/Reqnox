package com.reqnox.security;

import com.reqnox.user.entity.RoleEntity;
import com.reqnox.user.entity.User;
import com.reqnox.util.HashUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Issues and decodes HS256 JWT access tokens and opaque refresh/reset tokens.
 */
@Service
@RequiredArgsConstructor
public class JwtService {

    public static final String CLAIM_EMAIL = "email";
    public static final String CLAIM_ROLES = "roles";
    public static final String CLAIM_TOKEN_TYPE = "token_type";
    public static final String TOKEN_TYPE_ACCESS = "access";

    private static final int OPAQUE_TOKEN_BYTE_LENGTH = 32;

    private final JwtEncoder jwtEncoder;
    private final JwtDecoder jwtDecoder;
    private final JwtProperties jwtProperties;

    /**
     * Generates a short-lived HS256 JWT access token with issuer, audience, subject, and role claims.
     */
    public String generateAccessToken(User user) {
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(jwtProperties.getAccessTokenExpirationSeconds());

        List<String> roleNames = user.getRoles().stream()
            .map(RoleEntity::getName)
            .map(Enum::name)
            .sorted()
            .toList();

        JwtClaimsSet claims = JwtClaimsSet.builder()
            .issuer(jwtProperties.getIssuer())
            .audience(List.of(jwtProperties.getAudience()))
            .issuedAt(now)
            .expiresAt(expiresAt)
            .subject(user.getId().toString())
            .id(UUID.randomUUID().toString())
            .claim(CLAIM_EMAIL, user.getEmail())
            .claim(CLAIM_ROLES, roleNames)
            .claim(CLAIM_TOKEN_TYPE, TOKEN_TYPE_ACCESS)
            .build();

        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    public Jwt decodeToken(String token) {
        return jwtDecoder.decode(token);
    }

    public String generateOpaqueToken() {
        return HashUtils.generateOpaqueToken(OPAQUE_TOKEN_BYTE_LENGTH);
    }

    public String hashToken(String rawToken) {
        return HashUtils.sha256Hex(rawToken);
    }

    public long getAccessTokenExpirationSeconds() {
        return jwtProperties.getAccessTokenExpirationSeconds();
    }

    public long getRefreshTokenExpirationSeconds() {
        return jwtProperties.getRefreshTokenExpirationSeconds();
    }
}
