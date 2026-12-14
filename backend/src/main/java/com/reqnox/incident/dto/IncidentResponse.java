package com.reqnox.incident.dto;

import com.reqnox.incident.entity.Incident;
import com.reqnox.incident.entity.IncidentSeverity;
import com.reqnox.incident.entity.IncidentStatus;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "Incident record")
public record IncidentResponse(
    UUID id,
    UUID monitorId,
    String monitorName,
    UUID workspaceId,
    String title,
    String errorDescription,
    IncidentSeverity severity,
    IncidentStatus status,
    int failureCount,
    Instant startedAt,
    Instant acknowledgedAt,
    Instant resolvedAt,
    long downtimeSeconds,
    Instant createdAt,
    Instant updatedAt
) {
    public static IncidentResponse from(Incident incident) {
        long liveDowntime = incident.getStatus() == IncidentStatus.RESOLVED
            ? incident.getDowntimeSeconds()
            : incident.computeCurrentDowntimeSeconds(Instant.now());
        return new IncidentResponse(
            incident.getId(),
            incident.getMonitor().getId(),
            incident.getMonitor().getName(),
            incident.getWorkspace().getId(),
            incident.getTitle(),
            incident.getErrorDescription(),
            incident.getSeverity(),
            incident.getStatus(),
            incident.getFailureCount(),
            incident.getStartedAt(),
            incident.getAcknowledgedAt(),
            incident.getResolvedAt(),
            liveDowntime,
            incident.getCreatedAt(),
            incident.getUpdatedAt()
        );
    }
}
