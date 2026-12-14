package com.reqnox.execution.dto;

import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.entity.ExecutionErrorCategory;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.request.entity.HttpMethodType;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "Stored execution history item")
public record ExecutionHistoryDto(
    UUID id,
    UUID workspaceId,
    UUID requestId,
    UUID monitorId,
    ExecutionType executionType,
    String requestName,
    HttpMethodType method,
    String targetUrl,
    Integer statusCode,
    boolean success,
    long responseTimeMs,
    long responseSizeBytes,
    String contentType,
    String responseHeadersJson,
    String responseBody,
    int assertionsPassed,
    int assertionsFailed,
    String assertionsResultJson,
    ExecutionErrorCategory errorCategory,
    String errorMessage,
    boolean timedOut,
    Instant executedAt
) {
    public static ExecutionHistoryDto from(Execution e, boolean includeDetails) {
        return new ExecutionHistoryDto(
            e.getId(),
            e.getWorkspace().getId(),
            e.getRequestId(),
            e.getMonitorId(),
            e.getExecutionType(),
            e.getRequestName(),
            e.getMethod(),
            e.getTargetUrl(),
            e.getStatusCode(),
            e.isSuccess(),
            e.getResponseTimeMs(),
            e.getResponseSizeBytes(),
            e.getContentType(),
            includeDetails ? e.getResponseHeadersJson() : null,
            includeDetails ? e.getResponseBody() : null,
            e.getAssertionsPassed(),
            e.getAssertionsFailed(),
            includeDetails ? e.getAssertionsResultJson() : null,
            e.getErrorCategory(),
            e.getErrorMessage(),
            e.isTimedOut(),
            e.getExecutedAt()
        );
    }
}
