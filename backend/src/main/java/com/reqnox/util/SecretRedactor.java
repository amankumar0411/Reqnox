package com.reqnox.util;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Redacts sensitive HTTP headers and secret JSON fields before logging or persistence.
 */
public final class SecretRedactor {

    private static final String REDACTED = "[REDACTED]";

    private static final Set<String> SENSITIVE_HEADERS = Set.of(
        "authorization",
        "proxy-authorization",
        "cookie",
        "set-cookie",
        "x-api-key",
        "x-auth-token",
        "x-access-token",
        "x-csrf-token",
        "x-xsrf-token"
    );

    private static final Pattern SENSITIVE_JSON_FIELD = Pattern.compile(
        "(\"(?:password|passwd|secret|token|access_token|refresh_token|api_key|apiKey|authorization|private_key|client_secret)\"\\s*:\\s*\")([^\"]*)(\")",
        Pattern.CASE_INSENSITIVE
    );

    private SecretRedactor() {
    }

    public static boolean isSensitiveHeader(String headerName) {
        if (headerName == null) {
            return false;
        }
        String lower = headerName.toLowerCase(Locale.ROOT);
        return SENSITIVE_HEADERS.contains(lower)
            || lower.contains("token")
            || lower.contains("secret")
            || lower.contains("api-key")
            || lower.contains("password");
    }

    public static Map<String, String> redactHeaders(Map<String, String> headers) {
        if (headers == null || headers.isEmpty()) {
            return Map.of();
        }
        Map<String, String> redacted = new LinkedHashMap<>();
        headers.forEach((key, value) ->
            redacted.put(key, isSensitiveHeader(key) ? REDACTED : value)
        );
        return redacted;
    }

    public static String redactBody(String body, int maxChars) {
        if (body == null) {
            return null;
        }
        String sanitized = SENSITIVE_JSON_FIELD.matcher(body).replaceAll("$1" + REDACTED + "$3");
        if (sanitized.length() > maxChars) {
            return sanitized.substring(0, maxChars) + "...[TRUNCATED]";
        }
        return sanitized;
    }
}
