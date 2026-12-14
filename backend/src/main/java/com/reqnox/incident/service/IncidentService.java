package com.reqnox.incident.service;

import com.reqnox.common.dto.PagedResponse;
import com.reqnox.common.event.AlertEventType;
import com.reqnox.common.event.MonitoringAlertEvent;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.incident.dto.IncidentResponse;
import com.reqnox.incident.entity.Incident;
import com.reqnox.incident.entity.IncidentSeverity;
import com.reqnox.incident.entity.IncidentStatus;
import com.reqnox.incident.repository.IncidentRepository;
import com.reqnox.monitor.entity.Monitor;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Manages incident creation, deduplication per monitor, acknowledgement, and resolution.
 */
@Service
@RequiredArgsConstructor
public class IncidentService {

    private static final List<IncidentStatus> ACTIVE_STATUSES = List.of(
        IncidentStatus.OPEN,
        IncidentStatus.ACKNOWLEDGED
    );

    private final IncidentRepository incidentRepository;
    private final WorkspaceService workspaceService;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(readOnly = true)
    public PagedResponse<IncidentResponse> listIncidents(
        UUID userId,
        UUID workspaceId,
        UUID monitorId,
        IncidentStatus status,
        Pageable pageable
    ) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        Page<IncidentResponse> page = incidentRepository
            .findFiltered(userId, workspaceId, monitorId, status, pageable)
            .map(IncidentResponse::from);
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public IncidentResponse getIncident(UUID incidentId, UUID userId) {
        return IncidentResponse.from(requireOwnedIncident(incidentId, userId));
    }

    @Transactional
    public IncidentResponse acknowledgeIncident(UUID incidentId, UUID userId) {
        Incident incident = requireOwnedIncident(incidentId, userId);
        if (incident.getStatus() == IncidentStatus.OPEN) {
            incident.setStatus(IncidentStatus.ACKNOWLEDGED);
            incident.setAcknowledgedAt(Instant.now());
            incident = incidentRepository.save(incident);
        }
        return IncidentResponse.from(incident);
    }

    @Transactional
    public IncidentResponse resolveIncident(UUID incidentId, UUID userId) {
        Incident incident = requireOwnedIncident(incidentId, userId);
        if (incident.getStatus() != IncidentStatus.RESOLVED) {
            Instant now = Instant.now();
            incident.setStatus(IncidentStatus.RESOLVED);
            incident.setResolvedAt(now);
            incident.setDowntimeSeconds(incident.computeCurrentDowntimeSeconds(now));
            incident = incidentRepository.save(incident);

            eventPublisher.publishEvent(new MonitoringAlertEvent(
                incident.getOwner().getId(),
                incident.getWorkspace().getId(),
                incident.getMonitor().getId(),
                incident.getMonitor().getName(),
                incident.getMonitor().getUrl(),
                incident.getId(),
                AlertEventType.INCIDENT_RESOLVED,
                "[RESOLVED] Incident manually resolved: " + incident.getMonitor().getName(),
                "Incident resolved manually by user.",
                null,
                null,
                now
            ));
        }
        return IncidentResponse.from(incident);
    }

    /**
     * Opens a new incident if none is currently OPEN/ACKNOWLEDGED for the monitor,
     * otherwise increments the active incident's failure counter without creating duplicates.
     */
    @Transactional
    public Incident openOrIncrementForMonitor(Monitor monitor, String errorDescription, IncidentSeverity severity) {
        Optional<Incident> existingOpt = incidentRepository
            .findFirstByMonitorIdAndStatusInOrderByStartedAtDesc(monitor.getId(), ACTIVE_STATUSES);

        Instant now = Instant.now();
        if (existingOpt.isPresent()) {
            Incident existing = existingOpt.get();
            existing.setFailureCount(existing.getFailureCount() + 1);
            existing.setErrorDescription(truncate(errorDescription, 1000));
            existing.setDowntimeSeconds(existing.computeCurrentDowntimeSeconds(now));
            return incidentRepository.save(existing);
        }

        Incident created = incidentRepository.save(Incident.builder()
            .monitor(monitor)
            .workspace(monitor.getWorkspace())
            .owner(monitor.getOwner())
            .title(monitor.getName() + " is DOWN")
            .errorDescription(truncate(errorDescription, 1000))
            .severity(severity != null ? severity : IncidentSeverity.HIGH)
            .status(IncidentStatus.OPEN)
            .failureCount(1)
            .startedAt(now)
            .downtimeSeconds(0L)
            .build());

        eventPublisher.publishEvent(new MonitoringAlertEvent(
            monitor.getOwner().getId(),
            monitor.getWorkspace().getId(),
            monitor.getId(),
            monitor.getName(),
            monitor.getUrl(),
            created.getId(),
            AlertEventType.INCIDENT_OPENED,
            "[INCIDENT OPENED] " + monitor.getName() + " is DOWN",
            errorDescription != null ? errorDescription : "Monitor crossed failure threshold.",
            null,
            monitor.getLastResponseTimeMs(),
            now
        ));

        return created;
    }

    @Transactional
    public Optional<Incident> resolveForMonitorRecovery(Monitor monitor) {
        Optional<Incident> existingOpt = incidentRepository
            .findFirstByMonitorIdAndStatusInOrderByStartedAtDesc(monitor.getId(), ACTIVE_STATUSES);
        if (existingOpt.isEmpty()) {
            return Optional.empty();
        }
        Instant now = Instant.now();
        Incident incident = existingOpt.get();
        incident.setStatus(IncidentStatus.RESOLVED);
        incident.setResolvedAt(now);
        incident.setDowntimeSeconds(incident.computeCurrentDowntimeSeconds(now));
        Incident saved = incidentRepository.save(incident);

        eventPublisher.publishEvent(new MonitoringAlertEvent(
            monitor.getOwner().getId(),
            monitor.getWorkspace().getId(),
            monitor.getId(),
            monitor.getName(),
            monitor.getUrl(),
            saved.getId(),
            AlertEventType.INCIDENT_RESOLVED,
            "[INCIDENT RESOLVED] " + monitor.getName() + " recovered",
            "Monitor recovered after " + saved.getDowntimeSeconds() + "s of downtime.",
            null,
            monitor.getLastResponseTimeMs(),
            now
        ));

        return Optional.of(saved);
    }

    private Incident requireOwnedIncident(UUID incidentId, UUID userId) {
        return incidentRepository.findByIdAndOwnerId(incidentId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Incident not found"));
    }

    private String truncate(String s, int max) {
        if (s == null || s.length() <= max) return s;
        return s.substring(0, max);
    }
}
