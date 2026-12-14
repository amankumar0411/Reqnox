package com.reqnox.monitor.dto;

import com.reqnox.monitor.entity.Monitor;
import com.reqnox.monitor.entity.MonitorInterval;
import com.reqnox.monitor.entity.MonitorStatus;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "Monitor summary and schedule status")
public record MonitorResponse(
    UUID id,
    UUID workspaceId,
    UUID requestId,
    UUID environmentId,
    String name,
    HttpMethodType method,
    String url,
    BodyType bodyType,
    AuthType authType,
    MonitorInterval interval,
    int timeoutMs,
    boolean followRedirects,
    int expectedStatusCode,
    Integer maxResponseTimeMs,
    int failureThreshold,
    int recoveryThreshold,
    int consecutiveFailures,
    int consecutiveSuccesses,
    boolean enabled,
    MonitorStatus status,
    boolean notifyOnDown,
    boolean notifyOnRecovery,
    boolean notifyOnSlowResponse,
    boolean checkSslExpiry,
    int sslExpiryWarningDays,
    Instant nextRunAt,
    Instant lastRunAt,
    Instant lastStatusChangeAt,
    Long lastResponseTimeMs,
    Instant createdAt,
    Instant updatedAt
) {
    public static MonitorResponse from(Monitor m) {
        return new MonitorResponse(
            m.getId(),
            m.getWorkspace().getId(),
            m.getRequestId(),
            m.getEnvironmentId(),
            m.getName(),
            m.getMethod(),
            m.getUrl(),
            m.getBodyType(),
            m.getAuthType(),
            MonitorInterval.fromSeconds(m.getIntervalSeconds()),
            m.getTimeoutMs(),
            m.isFollowRedirects(),
            m.getExpectedStatusCode(),
            m.getMaxResponseTimeMs(),
            m.getFailureThreshold(),
            m.getRecoveryThreshold(),
            m.getConsecutiveFailures(),
            m.getConsecutiveSuccesses(),
            m.isEnabled(),
            m.getStatus(),
            m.isNotifyOnDown(),
            m.isNotifyOnRecovery(),
            m.isNotifyOnSlowResponse(),
            m.isCheckSslExpiry(),
            m.getSslExpiryWarningDays(),
            m.getNextRunAt(),
            m.getLastRunAt(),
            m.getLastStatusChangeAt(),
            m.getLastResponseTimeMs(),
            m.getCreatedAt(),
            m.getUpdatedAt()
        );
    }
}
