package com.reqnox.security;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Externalized JWT signing and token lifetime configuration.
 */
@Getter
@Setter
@Validated
@ConfigurationProperties(prefix = "reqnox.security.jwt")
public class JwtProperties {

    @NotBlank(message = "JWT_SECRET must be configured")
    private String secret;

    @NotBlank(message = "JWT issuer must be configured")
    private String issuer = "reqnox-api";

    @NotBlank(message = "JWT audience must be configured")
    private String audience = "reqnox-clients";

    @Positive
    private long accessTokenExpirationSeconds = 900;

    @Positive
    private long refreshTokenExpirationSeconds = 604800;
}
