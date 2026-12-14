package com.reqnox.monitor.service;

import com.reqnox.common.dto.PagedResponse;
import com.reqnox.environment.service.EnvironmentService;
import com.reqnox.exception.BadRequestException;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.execution.dto.ExecutionHistoryDto;
import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.monitor.dto.CreateMonitorRequest;
import com.reqnox.monitor.dto.MonitorResponse;
import com.reqnox.monitor.dto.MonitorStatsResponse;
import com.reqnox.monitor.dto.UpdateMonitorRequest;
import com.reqnox.monitor.entity.Monitor;
import com.reqnox.monitor.entity.MonitorInterval;
import com.reqnox.monitor.entity.MonitorStatus;
import com.reqnox.monitor.repository.MonitorRepository;
import com.reqnox.request.dto.KeyValueDto;
import com.reqnox.request.entity.ApiRequest;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.request.service.ApiRequestService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * Manages monitor configuration, quotas, pause/resume lifecycle, history, and stats.
 */
@Service
@RequiredArgsConstructor
public class MonitorService {

    private final MonitorRepository monitorRepository;
    private final ExecutionRepository executionRepository;
    private final WorkspaceService workspaceService;
    private final UserService userService;
    private final ApiRequestService apiRequestService;
    private final EnvironmentService environmentService;
    private final JsonMapper jsonMapper;

    @Value("${reqnox.monitoring.max-monitors-per-user:25}")
    private int maxMonitorsPerUser;

    @Transactional(readOnly = true)
    public PagedResponse<MonitorResponse> listMonitors(
        UUID userId,
        UUID workspaceId,
        MonitorStatus status,
        Pageable pageable
    ) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        Page<MonitorResponse> page = monitorRepository
            .findByOwnerFiltered(userId, workspaceId, status, pageable)
            .map(MonitorResponse::from);
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public MonitorResponse getMonitor(UUID monitorId, UUID userId) {
        return MonitorResponse.from(requireOwnedMonitor(monitorId, userId));
    }

    @Transactional
    public MonitorResponse createMonitor(UUID userId, CreateMonitorRequest request) {
        long existingCount = monitorRepository.countByOwnerId(userId);
        if (existingCount >= maxMonitorsPerUser) {
            throw new BadRequestException(
                "MONITOR_QUOTA_EXCEEDED",
                "Monitor quota exceeded. Maximum allowed monitors per user: " + maxMonitorsPerUser
            );
        }

        User owner = userService.findEntityById(userId);
        Workspace workspace = workspaceService.resolveWorkspaceOrPersonal(request.workspaceId(), userId);

        if (request.environmentId() != null) {
            environmentService.requireOwnedEnvironment(request.environmentId(), userId);
        }

        HttpMethodType method = request.method();
        String url = request.url();
        BodyType bodyType = request.bodyType();
        String rawBody = request.rawBody();
        AuthType authType = request.authType();
        String authConfigEncrypted = apiRequestService.encryptAuthConfig(authType, request.authConfig());
        String headersJson = serializeHeaders(request.headers());
        int timeoutMs = request.timeoutMs() != null ? request.timeoutMs() : 10000;
        boolean followRedirects = request.followRedirects() == null || request.followRedirects();

        UUID linkedRequestId = request.requestId();
        if (linkedRequestId != null) {
            ApiRequest savedReq = apiRequestService.requireOwnedRequest(linkedRequestId, userId);
            workspace = savedReq.getWorkspace();
            if (method == null) method = savedReq.getMethod();
            if (url == null || url.isBlank()) url = savedReq.getUrl();
            if (bodyType == null) bodyType = savedReq.getBodyType();
            if (rawBody == null) rawBody = savedReq.getRawBody();
            if (authType == null) {
                authType = savedReq.getAuthType();
                authConfigEncrypted = savedReq.getAuthConfigEncrypted();
            }
            if (request.headers() == null) {
                List<KeyValueDto> reqHeaders = savedReq.getHeaders().stream()
                    .map(h -> new KeyValueDto(h.getHeaderKey(), h.getHeaderValue(), h.isEnabled()))
                    .toList();
                headersJson = serializeHeaders(reqHeaders);
            }
            if (request.timeoutMs() == null) timeoutMs = savedReq.getTimeoutMs();
            if (request.followRedirects() == null) followRedirects = savedReq.isFollowRedirects();
        }

        if (method == null) {
            method = HttpMethodType.GET;
        }
        if (url == null || url.isBlank()) {
            throw new BadRequestException("URL_REQUIRED", "Either url or a valid requestId must be provided");
        }

        boolean enabled = request.enabled() == null || request.enabled();
        MonitorInterval interval = request.interval() != null ? request.interval() : MonitorInterval.FIVE_MINUTES;
        Instant now = Instant.now();

        Monitor monitor = Monitor.builder()
            .workspace(workspace)
            .owner(owner)
            .requestId(linkedRequestId)
            .environmentId(request.environmentId())
            .name(request.name().trim())
            .method(method)
            .url(url.trim())
            .headersJson(headersJson)
            .bodyType(bodyType != null ? bodyType : BodyType.NONE)
            .rawBody(rawBody)
            .authType(authType != null ? authType : AuthType.NONE)
            .authConfigEncrypted(authConfigEncrypted)
            .intervalSeconds(interval.getSeconds())
            .timeoutMs(timeoutMs)
            .followRedirects(followRedirects)
            .expectedStatusCode(request.expectedStatusCode() != null ? request.expectedStatusCode() : 200)
            .maxResponseTimeMs(request.maxResponseTimeMs())
            .failureThreshold(request.failureThreshold() != null ? request.failureThreshold() : 2)
            .recoveryThreshold(request.recoveryThreshold() != null ? request.recoveryThreshold() : 2)
            .consecutiveFailures(0)
            .consecutiveSuccesses(0)
            .enabled(enabled)
            .status(enabled ? MonitorStatus.UNKNOWN : MonitorStatus.PAUSED)
            .notifyOnDown(request.notifyOnDown() == null || request.notifyOnDown())
            .notifyOnRecovery(request.notifyOnRecovery() == null || request.notifyOnRecovery())
            .notifyOnSlowResponse(Boolean.TRUE.equals(request.notifyOnSlowResponse()))
            .checkSslExpiry(Boolean.TRUE.equals(request.checkSslExpiry()))
            .sslExpiryWarningDays(request.sslExpiryWarningDays() != null ? request.sslExpiryWarningDays() : 14)
            .nextRunAt(now)
            .build();

        return MonitorResponse.from(monitorRepository.save(monitor));
    }

    @Transactional
    public MonitorResponse updateMonitor(UUID monitorId, UUID userId, UpdateMonitorRequest request) {
        Monitor monitor = requireOwnedMonitor(monitorId, userId);

        if (request.environmentId() != null) {
            environmentService.requireOwnedEnvironment(request.environmentId(), userId);
            monitor.setEnvironmentId(request.environmentId());
        }
        if (request.name() != null && !request.name().isBlank()) {
            monitor.setName(request.name().trim());
        }
        if (request.method() != null) {
            monitor.setMethod(request.method());
        }
        if (request.url() != null && !request.url().isBlank()) {
            monitor.setUrl(request.url().trim());
        }
        if (request.headers() != null) {
            monitor.setHeadersJson(serializeHeaders(request.headers()));
        }
        if (request.bodyType() != null) {
            monitor.setBodyType(request.bodyType());
        }
        if (request.rawBody() != null) {
            monitor.setRawBody(request.rawBody());
        }
        if (request.authType() != null) {
            monitor.setAuthType(request.authType());
            if (request.authType() == AuthType.NONE) {
                monitor.setAuthConfigEncrypted(null);
            }
        }
        if (request.authConfig() != null) {
            monitor.setAuthConfigEncrypted(apiRequestService.encryptAuthConfig(monitor.getAuthType(), request.authConfig()));
        }
        if (request.interval() != null) {
            monitor.setIntervalSeconds(request.interval().getSeconds());
        }
        if (request.timeoutMs() != null) {
            monitor.setTimeoutMs(request.timeoutMs());
        }
        if (request.followRedirects() != null) {
            monitor.setFollowRedirects(request.followRedirects());
        }
        if (request.expectedStatusCode() != null) {
            monitor.setExpectedStatusCode(request.expectedStatusCode());
        }
        if (request.maxResponseTimeMs() != null) {
            monitor.setMaxResponseTimeMs(request.maxResponseTimeMs());
        }
        if (request.failureThreshold() != null) {
            monitor.setFailureThreshold(request.failureThreshold());
        }
        if (request.recoveryThreshold() != null) {
            monitor.setRecoveryThreshold(request.recoveryThreshold());
        }
        if (request.notifyOnDown() != null) {
            monitor.setNotifyOnDown(request.notifyOnDown());
        }
        if (request.notifyOnRecovery() != null) {
            monitor.setNotifyOnRecovery(request.notifyOnRecovery());
        }
        if (request.notifyOnSlowResponse() != null) {
            monitor.setNotifyOnSlowResponse(request.notifyOnSlowResponse());
        }
        if (request.checkSslExpiry() != null) {
            monitor.setCheckSslExpiry(request.checkSslExpiry());
        }
        if (request.sslExpiryWarningDays() != null) {
            monitor.setSslExpiryWarningDays(request.sslExpiryWarningDays());
        }

        return MonitorResponse.from(monitorRepository.save(monitor));
    }

    @Transactional
    public void deleteMonitor(UUID monitorId, UUID userId) {
        Monitor monitor = requireOwnedMonitor(monitorId, userId);
        monitorRepository.delete(monitor);
    }

    @Transactional
    public MonitorResponse pauseMonitor(UUID monitorId, UUID userId) {
        Monitor monitor = requireOwnedMonitor(monitorId, userId);
        monitor.setEnabled(false);
        monitor.setStatus(MonitorStatus.PAUSED);
        monitor.setLastStatusChangeAt(Instant.now());
        return MonitorResponse.from(monitorRepository.save(monitor));
    }

    @Transactional
    public MonitorResponse resumeMonitor(UUID monitorId, UUID userId) {
        Monitor monitor = requireOwnedMonitor(monitorId, userId);
        Instant now = Instant.now();
        monitor.setEnabled(true);
        monitor.setStatus(MonitorStatus.UNKNOWN);
        monitor.setConsecutiveFailures(0);
        monitor.setConsecutiveSuccesses(0);
        monitor.setNextRunAt(now);
        monitor.setLastStatusChangeAt(now);
        return MonitorResponse.from(monitorRepository.save(monitor));
    }

    @Transactional(readOnly = true)
    public PagedResponse<ExecutionHistoryDto> getMonitorHistory(UUID monitorId, UUID userId, Pageable pageable) {
        requireOwnedMonitor(monitorId, userId);
        Page<ExecutionHistoryDto> page = executionRepository
            .findByMonitorIdAndOwnerIdOrderByExecutedAtDesc(monitorId, userId, pageable)
            .map(e -> ExecutionHistoryDto.from(e, false));
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public MonitorStatsResponse getMonitorStats(UUID monitorId, UUID userId, Instant from, Instant to) {
        Monitor monitor = requireOwnedMonitor(monitorId, userId);
        Instant end = to != null ? to : Instant.now();
        Instant start = from != null ? from : end.minus(24, ChronoUnit.HOURS);

        List<Execution> checks = executionRepository.findByMonitorIdAndExecutedAtBetweenOrderByExecutedAtAsc(
            monitorId, start, end
        );

        long total = checks.size();
        long successful = checks.stream().filter(Execution::isSuccess).count();
        long failed = total - successful;
        // Missing observations are never treated as uptime: 0 checks -> 0.0%
        double uptimePct = total == 0 ? 0.0 : Math.round((successful * 10000.0) / total) / 100.0;

        List<Long> latencies = checks.stream()
            .map(Execution::getResponseTimeMs)
            .sorted()
            .toList();

        double avg = latencies.isEmpty() ? 0.0
            : Math.round(latencies.stream().mapToLong(Long::longValue).average().orElse(0.0) * 100.0) / 100.0;
        long min = latencies.isEmpty() ? 0L : latencies.get(0);
        long max = latencies.isEmpty() ? 0L : latencies.get(latencies.size() - 1);
        long p95 = percentile(latencies, 0.95);

        return new MonitorStatsResponse(
            monitorId,
            monitor.getStatus(),
            total,
            successful,
            failed,
            uptimePct,
            avg,
            min,
            max,
            p95,
            start,
            end
        );
    }

    @Transactional(readOnly = true)
    public Monitor requireOwnedMonitor(UUID monitorId, UUID userId) {
        return monitorRepository.findByIdAndOwnerId(monitorId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Monitor not found"));
    }

    private long percentile(List<Long> sorted, double p) {
        if (sorted.isEmpty()) return 0L;
        int idx = (int) Math.ceil(p * sorted.size()) - 1;
        return sorted.get(Math.max(0, Math.min(idx, sorted.size() - 1)));
    }

    private String serializeHeaders(List<KeyValueDto> headers) {
        if (headers == null || headers.isEmpty()) {
            return null;
        }
        try {
            return jsonMapper.writeValueAsString(headers);
        } catch (Exception ex) {
            throw new BadRequestException("INVALID_HEADERS", "Unable to serialize headers");
        }
    }
}
