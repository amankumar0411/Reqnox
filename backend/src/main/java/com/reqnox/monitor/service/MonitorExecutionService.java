package com.reqnox.monitor.service;

import com.reqnox.common.event.AlertEventType;
import com.reqnox.common.event.MonitoringAlertEvent;
import com.reqnox.execution.dto.ExecuteRequestDto;
import com.reqnox.execution.dto.ExecutionResponse;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.execution.service.HttpExecutionService;
import com.reqnox.incident.entity.IncidentSeverity;
import com.reqnox.incident.service.IncidentService;
import com.reqnox.monitor.entity.Monitor;
import com.reqnox.monitor.entity.MonitorStatus;
import com.reqnox.monitor.repository.MonitorRepository;
import com.reqnox.request.dto.AssertionDto;
import com.reqnox.request.dto.KeyValueDto;
import com.reqnox.request.dto.RequestAuthConfigDto;
import com.reqnox.request.entity.AssertionType;
import com.reqnox.util.CryptoService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * Executes claimed monitors with bounded exponential backoff retries,
 * updates monitor status state machine, and triggers incidents & alerts.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MonitorExecutionService {

    private final MonitorRepository monitorRepository;
    private final HttpExecutionService httpExecutionService;
    private final IncidentService incidentService;
    private final CryptoService cryptoService;
    private final JsonMapper jsonMapper;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${reqnox.monitoring.max-retries:2}")
    private int maxRetries;

    @Value("${reqnox.monitoring.lease-duration-seconds:120}")
    private long leaseDurationSeconds;

    /**
     * Executes a single monitor after atomically claiming its lease.
     */
    @Transactional
    public ExecutionResponse executeScheduledMonitor(UUID monitorId, String workerId) {
        Monitor monitor = monitorRepository.findById(monitorId).orElse(null);
        if (monitor == null) {
            return null;
        }
        return runAndUpdateState(monitor, false);
    }

    /**
     * Executes a monitor immediately on demand (manual trigger), respecting lease protection.
     */
    @Transactional
    public ExecutionResponse triggerManualRun(UUID monitorId, UUID userId) {
        Monitor monitor = monitorRepository.findByIdAndOwnerId(monitorId, userId)
            .orElseThrow(() -> new com.reqnox.exception.ResourceNotFoundException("Monitor not found"));

        Instant now = Instant.now();
        int claimed = monitorRepository.claimMonitorForManualRun(
            monitorId,
            "manual-" + userId,
            now,
            now.plusSeconds(leaseDurationSeconds)
        );
        if (claimed == 0) {
            throw new com.reqnox.exception.BadRequestException(
                "MONITOR_ALREADY_RUNNING",
                "Monitor execution is already in progress"
            );
        }
        return runAndUpdateState(monitor, true);
    }

    private ExecutionResponse runAndUpdateState(Monitor monitor, boolean manualRun) {
        Instant now = Instant.now();
        ExecuteRequestDto requestDto = buildMonitorRequest(monitor);
        ExecutionResponse finalResponse = null;

        try {
            finalResponse = httpExecutionService.executeInternal(
                monitor.getOwner().getId(),
                monitor.getWorkspace(),
                monitor.getRequestId(),
                monitor.getId(),
                manualRun ? ExecutionType.MANUAL : ExecutionType.SCHEDULED,
                requestDto
            );

            // Bounded exponential backoff retries only for automated scheduled runs
            if (!manualRun && !finalResponse.success()) {
                for (int attempt = 1; attempt <= maxRetries; attempt++) {
                    sleepBackoff(attempt);
                    ExecutionResponse retryResponse = httpExecutionService.executeInternal(
                        monitor.getOwner().getId(),
                        monitor.getWorkspace(),
                        monitor.getRequestId(),
                        monitor.getId(),
                        ExecutionType.RETRY,
                        requestDto
                    );
                    finalResponse = retryResponse;
                    if (retryResponse.success()) {
                        break;
                    }
                }
            }

            applyStateTransition(monitor, finalResponse, now);
        } catch (Exception ex) {
            log.error("Monitor {} execution encountered unexpected error: {}", monitor.getId(), ex.getMessage(), ex);
            applyFailureTransition(monitor, ex.getMessage(), null, null, now);
        } finally {
            monitor.setLockedUntil(null);
            monitor.setLockedBy(null);
            monitor.setLastRunAt(now);
            if (!manualRun) {
                monitor.setNextRunAt(now.plusSeconds(monitor.getIntervalSeconds()));
            }
            monitorRepository.save(monitor);
        }

        return finalResponse;
    }

    private void applyStateTransition(Monitor monitor, ExecutionResponse response, Instant now) {
        monitor.setLastResponseTimeMs(response.responseTimeMs());

        if (!response.success()) {
            String err = response.errorMessage() != null
                ? response.errorMessage()
                : "Expected status " + monitor.getExpectedStatusCode() + " but got " + response.statusCode();
            applyFailureTransition(monitor, err, response.statusCode(), response.responseTimeMs(), now);
            return;
        }

        boolean slowResponse = monitor.getMaxResponseTimeMs() != null
            && response.responseTimeMs() > monitor.getMaxResponseTimeMs();

        MonitorStatus previousStatus = monitor.getStatus();
        monitor.setConsecutiveFailures(0);
        monitor.setConsecutiveSuccesses(monitor.getConsecutiveSuccesses() + 1);

        if (previousStatus == MonitorStatus.DOWN) {
            if (monitor.getConsecutiveSuccesses() >= monitor.getRecoveryThreshold()) {
                MonitorStatus nextStatus = slowResponse ? MonitorStatus.DEGRADED : MonitorStatus.UP;
                monitor.setStatus(nextStatus);
                monitor.setLastStatusChangeAt(now);
                incidentService.resolveForMonitorRecovery(monitor);
                if (monitor.isNotifyOnRecovery()) {
                    eventPublisher.publishEvent(new MonitoringAlertEvent(
                        monitor.getOwner().getId(),
                        monitor.getWorkspace().getId(),
                        monitor.getId(),
                        monitor.getName(),
                        monitor.getUrl(),
                        null,
                        AlertEventType.MONITOR_RECOVERED,
                        "[RECOVERED] " + monitor.getName() + " is back UP",
                        "Monitor passed recovery threshold (" + response.statusCode() + ", " + response.responseTimeMs() + "ms).",
                        response.statusCode(),
                        response.responseTimeMs(),
                        now
                    ));
                }
            }
        } else {
            MonitorStatus nextStatus = slowResponse ? MonitorStatus.DEGRADED : MonitorStatus.UP;
            if (previousStatus != nextStatus) {
                monitor.setStatus(nextStatus);
                monitor.setLastStatusChangeAt(now);
            }
            if (slowResponse && monitor.isNotifyOnSlowResponse()) {
                eventPublisher.publishEvent(new MonitoringAlertEvent(
                    monitor.getOwner().getId(),
                    monitor.getWorkspace().getId(),
                    monitor.getId(),
                    monitor.getName(),
                    monitor.getUrl(),
                    null,
                    AlertEventType.SLOW_RESPONSE,
                    "[SLOW RESPONSE] " + monitor.getName(),
                    "Response time " + response.responseTimeMs() + "ms exceeded threshold " + monitor.getMaxResponseTimeMs() + "ms.",
                    response.statusCode(),
                    response.responseTimeMs(),
                    now
                ));
            }
        }

        if (monitor.isCheckSslExpiry() && response.sslCertificateExpiresAt() != null) {
            Instant warningThreshold = now.plus(monitor.getSslExpiryWarningDays(), ChronoUnit.DAYS);
            if (response.sslCertificateExpiresAt().isBefore(warningThreshold)) {
                eventPublisher.publishEvent(new MonitoringAlertEvent(
                    monitor.getOwner().getId(),
                    monitor.getWorkspace().getId(),
                    monitor.getId(),
                    monitor.getName(),
                    monitor.getUrl(),
                    null,
                    AlertEventType.SSL_EXPIRY_WARNING,
                    "[SSL EXPIRY WARNING] " + monitor.getName(),
                    "TLS certificate expires at " + response.sslCertificateExpiresAt(),
                    response.statusCode(),
                    response.responseTimeMs(),
                    now
                ));
            }
        }
    }

    private void applyFailureTransition(
        Monitor monitor,
        String errorDescription,
        Integer statusCode,
        Long responseTimeMs,
        Instant now
    ) {
        MonitorStatus previousStatus = monitor.getStatus();
        monitor.setConsecutiveSuccesses(0);
        monitor.setConsecutiveFailures(monitor.getConsecutiveFailures() + 1);

        if (monitor.getConsecutiveFailures() >= monitor.getFailureThreshold()) {
            boolean newlyDown = previousStatus != MonitorStatus.DOWN;
            monitor.setStatus(MonitorStatus.DOWN);
            if (newlyDown) {
                monitor.setLastStatusChangeAt(now);
            }
            incidentService.openOrIncrementForMonitor(monitor, errorDescription, IncidentSeverity.HIGH);

            if (newlyDown && monitor.isNotifyOnDown()) {
                eventPublisher.publishEvent(new MonitoringAlertEvent(
                    monitor.getOwner().getId(),
                    monitor.getWorkspace().getId(),
                    monitor.getId(),
                    monitor.getName(),
                    monitor.getUrl(),
                    null,
                    AlertEventType.MONITOR_DOWN,
                    "[DOWN] " + monitor.getName() + " failed",
                    errorDescription,
                    statusCode,
                    responseTimeMs,
                    now
                ));
            }
        } else if (previousStatus != MonitorStatus.DOWN) {
            monitor.setStatus(MonitorStatus.DEGRADED);
            if (previousStatus != MonitorStatus.DEGRADED) {
                monitor.setLastStatusChangeAt(now);
            }
        }
    }

    private ExecuteRequestDto buildMonitorRequest(Monitor monitor) {
        List<KeyValueDto> headers = deserializeHeaders(monitor.getHeadersJson());
        RequestAuthConfigDto authConfig = decryptAuthConfig(monitor.getAuthConfigEncrypted());
        List<AssertionDto> assertions = List.of(
            new AssertionDto(AssertionType.STATUS_CODE, null, String.valueOf(monitor.getExpectedStatusCode()), true)
        );
        return new ExecuteRequestDto(
            monitor.getWorkspace().getId(),
            monitor.getEnvironmentId(),
            monitor.getName(),
            monitor.getMethod(),
            monitor.getUrl(),
            monitor.getBodyType(),
            monitor.getRawBody(),
            null,
            monitor.getAuthType(),
            authConfig,
            monitor.getTimeoutMs(),
            monitor.isFollowRedirects(),
            false,
            headers,
            List.of(),
            assertions
        );
    }

    private List<KeyValueDto> deserializeHeaders(String headersJson) {
        if (headersJson == null || headersJson.isBlank()) {
            return List.of();
        }
        try {
            return jsonMapper.readValue(headersJson, new TypeReference<>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }

    private RequestAuthConfigDto decryptAuthConfig(String encrypted) {
        if (encrypted == null || encrypted.isBlank()) {
            return null;
        }
        try {
            String json = cryptoService.decrypt(encrypted);
            return jsonMapper.readValue(json, RequestAuthConfigDto.class);
        } catch (Exception ex) {
            return null;
        }
    }

    private void sleepBackoff(int attempt) {
        long millis = Math.min(1000L, 200L * (1L << (attempt - 1)));
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }
}
