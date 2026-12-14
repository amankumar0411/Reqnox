package com.reqnox.common.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event emitted on monitor state transitions, slow responses, SSL expiry warnings, and incidents.
 */
public record MonitoringAlertEvent(
    UUID ownerId,
    UUID workspaceId,
    UUID monitorId,
    String monitorName,
    String targetUrl,
    UUID incidentId,
    AlertEventType eventType,
    String subject,
    String summary,
    Integer statusCode,
    Long responseTimeMs,
    Instant occurredAt
) {
}
