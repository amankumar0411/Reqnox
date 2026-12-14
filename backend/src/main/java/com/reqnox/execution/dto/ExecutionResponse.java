package com.reqnox.execution.dto;

import com.reqnox.execution.entity.ExecutionErrorCategory;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.request.entity.HttpMethodType;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Schema(description = "HTTP request execution response")
public record ExecutionResponse(
    UUID executionId,
    UUID requestId,
    UUID monitorId,
    ExecutionType executionType,
    HttpMethodType method,
    String targetUrl,
    Integer statusCode,
    boolean success,
    long responseTimeMs,
    long responseSizeBytes,
    String contentType,
    Map<String, String> responseHeaders,
    String responseBody,
    List<AssertionResultDto> assertions,
    int assertionsPassed,
    int assertionsFailed,
    ExecutionErrorCategory errorCategory,
    String errorMessage,
    boolean timedOut,
    Instant sslCertificateExpiresAt,
    Instant executedAt
) {
}
