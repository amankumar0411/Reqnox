package com.reqnox.exception;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;

/**
 * Uniform error payload returned by global exception and security handlers.
 */
@Schema(description = "Standardized API error response")
public record ApiErrorResponse(
    boolean success,
    String message,
    String errorCode,
    List<ApiFieldError> errors,
    Instant timestamp,
    String path
) {
    public static ApiErrorResponse of(String errorCode, String message, String path) {
        return new ApiErrorResponse(false, message, errorCode, List.of(), Instant.now(), path);
    }

    public static ApiErrorResponse withErrors(
        String errorCode,
        String message,
        List<ApiFieldError> errors,
        String path
    ) {
        return new ApiErrorResponse(false, message, errorCode, errors, Instant.now(), path);
    }

    @Schema(description = "Field-level validation error detail")
    public record ApiFieldError(String field, String message) {
    }
}
