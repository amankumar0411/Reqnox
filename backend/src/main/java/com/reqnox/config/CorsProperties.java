package com.reqnox.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * Externalized CORS configuration for the Reqnox dashboard and Chrome extension.
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "reqnox.security.cors")
public class CorsProperties {

    private List<String> allowedOriginPatterns = List.of(
        "http://localhost:3000",
        "http://localhost:5173",
        "chrome-extension://*"
    );

    private List<String> allowedMethods = List.of(
        "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"
    );

    private List<String> allowedHeaders = List.of(
        "Authorization", "Content-Type", "X-Requested-With", "X-Client-Type", "X-XSRF-TOKEN"
    );

    private List<String> exposedHeaders = List.of("Authorization", "Retry-After");

    private boolean allowCredentials = true;

    private long maxAgeSeconds = 3600;
}
