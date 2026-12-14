package com.reqnox.security;

import com.reqnox.exception.InvalidTokenException;
import org.springframework.security.core.Authentication;

import java.util.UUID;

/**
 * Extracts the authenticated user's UUID from the Spring Security context.
 */
public final class SecurityUtils {

    private SecurityUtils() {
    }

    public static UUID requireUserId(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new InvalidTokenException("Authentication principal is missing");
        }
        try {
            return UUID.fromString(authentication.getName());
        } catch (IllegalArgumentException ex) {
            throw new InvalidTokenException("Invalid user identifier in token subject");
        }
    }
}
