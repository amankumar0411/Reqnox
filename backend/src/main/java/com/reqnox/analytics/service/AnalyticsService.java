package com.reqnox.analytics.service;

import com.reqnox.analytics.dto.ActivityFeedResponse;
import com.reqnox.analytics.dto.AnalyticsSummaryResponse;
import com.reqnox.analytics.dto.DashboardOverviewResponse;
import com.reqnox.analytics.dto.ErrorDistributionDto;
import com.reqnox.analytics.dto.ResponseTimePointDto;
import com.reqnox.analytics.dto.StatusCodeCountDto;
import com.reqnox.analytics.dto.UptimeAnalyticsResponse;
import com.reqnox.exception.BadRequestException;
import com.reqnox.execution.dto.ExecutionHistoryDto;
import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.entity.ExecutionErrorCategory;
import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.incident.dto.IncidentResponse;
import com.reqnox.incident.entity.Incident;
import com.reqnox.incident.entity.IncidentStatus;
import com.reqnox.incident.repository.IncidentRepository;
import com.reqnox.monitor.entity.Monitor;
import com.reqnox.monitor.entity.MonitorStatus;
import com.reqnox.monitor.repository.MonitorRepository;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/**
 * Computes dashboard metrics, latency percentiles, uptime, error distributions, and Recharts time series.
 */
@Service
@RequiredArgsConstructor
public class AnalyticsService {

    private static final DateTimeFormatter HOUR_LABEL = DateTimeFormatter.ofPattern("MM-dd HH:00").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DAY_LABEL = DateTimeFormatter.ofPattern("yyyy-MM-dd").withZone(ZoneOffset.UTC);

    private final ExecutionRepository executionRepository;
    private final MonitorRepository monitorRepository;
    private final IncidentRepository incidentRepository;
    private final WorkspaceService workspaceService;

    @Transactional(readOnly = true)
    public DashboardOverviewResponse getDashboardOverview(
        UUID userId,
        UUID workspaceId,
        String range,
        Instant from,
        Instant to
    ) {
        DateWindow window = resolveWindow(range, from, to);
        List<Execution> executions = loadExecutions(userId, workspaceId, window);
        List<Monitor> monitors = loadMonitors(userId, workspaceId);

        long healthy = monitors.stream().filter(m -> m.getStatus() == MonitorStatus.UP).count();
        long degraded = monitors.stream().filter(m -> m.getStatus() == MonitorStatus.DEGRADED).count();
        long unhealthy = monitors.stream().filter(m -> m.getStatus() == MonitorStatus.DOWN).count();
        long paused = monitors.stream().filter(m -> m.getStatus() == MonitorStatus.PAUSED).count();
        long unknown = monitors.stream().filter(m -> m.getStatus() == MonitorStatus.UNKNOWN).count();

        long activeMonitored = healthy + degraded + unhealthy;
        double availability = activeMonitored == 0
            ? 0.0
            : round2((healthy + degraded) * 100.0 / activeMonitored);

        long activeIncidents = incidentRepository.countByOwnerIdAndStatusIn(
            userId, List.of(IncidentStatus.OPEN, IncidentStatus.ACKNOWLEDGED)
        );

        return new DashboardOverviewResponse(
            computeSummary(executions, window),
            monitors.size(),
            healthy,
            degraded,
            unhealthy,
            paused,
            unknown,
            activeIncidents,
            availability,
            computeResponseTimeTrend(executions, window),
            computeStatusCodeDistribution(executions),
            getRecentActivity(userId, workspaceId)
        );
    }

    @Transactional(readOnly = true)
    public AnalyticsSummaryResponse getSummary(UUID userId, UUID workspaceId, String range, Instant from, Instant to) {
        DateWindow window = resolveWindow(range, from, to);
        List<Execution> executions = loadExecutions(userId, workspaceId, window);
        return computeSummary(executions, window);
    }

    @Transactional(readOnly = true)
    public List<ResponseTimePointDto> getResponseTimeTrend(
        UUID userId,
        UUID workspaceId,
        String range,
        Instant from,
        Instant to
    ) {
        DateWindow window = resolveWindow(range, from, to);
        List<Execution> executions = loadExecutions(userId, workspaceId, window);
        return computeResponseTimeTrend(executions, window);
    }

    @Transactional(readOnly = true)
    public List<StatusCodeCountDto> getStatusCodeDistribution(
        UUID userId,
        UUID workspaceId,
        String range,
        Instant from,
        Instant to
    ) {
        DateWindow window = resolveWindow(range, from, to);
        List<Execution> executions = loadExecutions(userId, workspaceId, window);
        return computeStatusCodeDistribution(executions);
    }

    @Transactional(readOnly = true)
    public UptimeAnalyticsResponse getUptimeAnalytics(
        UUID userId,
        UUID workspaceId,
        String range,
        Instant from,
        Instant to
    ) {
        DateWindow window = resolveWindow(range, from, to);
        List<Monitor> monitors = loadMonitors(userId, workspaceId);
        List<Execution> executions = loadExecutions(userId, workspaceId, window);
        List<Incident> incidents = incidentRepository.findByOwnerIdAndStartedAtBetween(userId, window.from(), window.to());

        Map<UUID, List<Execution>> checksByMonitor = new LinkedHashMap<>();
        for (Execution e : executions) {
            if (e.getMonitorId() != null) {
                checksByMonitor.computeIfAbsent(e.getMonitorId(), k -> new ArrayList<>()).add(e);
            }
        }

        Map<UUID, Long> downtimeByMonitor = new LinkedHashMap<>();
        for (Incident inc : incidents) {
            UUID mId = inc.getMonitor().getId();
            Instant end = inc.getResolvedAt() != null ? inc.getResolvedAt() : window.to();
            Instant clampedStart = inc.getStartedAt().isBefore(window.from()) ? window.from() : inc.getStartedAt();
            Instant clampedEnd = end.isAfter(window.to()) ? window.to() : end;
            long seconds = Math.max(0L, Duration.between(clampedStart, clampedEnd).getSeconds());
            downtimeByMonitor.merge(mId, seconds, Long::sum);
        }

        long totalChecks = 0;
        long totalSuccess = 0;
        long totalDowntime = 0;
        List<UptimeAnalyticsResponse.MonitorUptimeItemDto> items = new ArrayList<>();

        for (Monitor monitor : monitors) {
            List<Execution> monChecks = checksByMonitor.getOrDefault(monitor.getId(), List.of());
            long observed = monChecks.size();
            long ok = monChecks.stream().filter(Execution::isSuccess).count();
            long fail = observed - ok;
            Double uptimePct = observed == 0 ? null : round2((ok * 100.0) / observed);
            long downtime = downtimeByMonitor.getOrDefault(monitor.getId(), 0L);

            totalChecks += observed;
            totalSuccess += ok;
            totalDowntime += downtime;

            items.add(new UptimeAnalyticsResponse.MonitorUptimeItemDto(
                monitor.getId(),
                monitor.getName(),
                monitor.getStatus(),
                observed,
                ok,
                fail,
                uptimePct,
                downtime
            ));
        }

        boolean hasObservations = totalChecks > 0;
        double overallUptime = hasObservations ? round2((totalSuccess * 100.0) / totalChecks) : 0.0;

        return new UptimeAnalyticsResponse(
            overallUptime,
            hasObservations,
            totalChecks,
            totalSuccess,
            totalChecks - totalSuccess,
            totalDowntime,
            items,
            window.from(),
            window.to()
        );
    }

    @Transactional(readOnly = true)
    public List<ErrorDistributionDto> getErrorDistribution(
        UUID userId,
        UUID workspaceId,
        String range,
        Instant from,
        Instant to
    ) {
        DateWindow window = resolveWindow(range, from, to);
        List<Execution> failed = loadExecutions(userId, workspaceId, window).stream()
            .filter(e -> !e.isSuccess())
            .toList();

        if (failed.isEmpty()) {
            return List.of();
        }

        Map<ExecutionErrorCategory, Long> counts = new LinkedHashMap<>();
        for (Execution e : failed) {
            ExecutionErrorCategory cat = e.getErrorCategory() != null ? e.getErrorCategory() : ExecutionErrorCategory.UNKNOWN;
            counts.merge(cat, 1L, Long::sum);
        }

        long totalFailed = failed.size();
        return counts.entrySet().stream()
            .sorted(Map.Entry.<ExecutionErrorCategory, Long>comparingByValue().reversed())
            .map(entry -> new ErrorDistributionDto(
                entry.getKey(),
                entry.getValue(),
                round2((entry.getValue() * 100.0) / totalFailed)
            ))
            .toList();
    }

    @Transactional(readOnly = true)
    public ActivityFeedResponse getRecentActivity(UUID userId, UUID workspaceId) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        List<ExecutionHistoryDto> recentExecs = executionRepository.findTop20ByOwnerIdOrderByExecutedAtDesc(userId).stream()
            .filter(e -> workspaceId == null || workspaceId.equals(e.getWorkspace().getId()))
            .limit(10)
            .map(e -> ExecutionHistoryDto.from(e, false))
            .toList();

        List<IncidentResponse> recentIncidents = incidentRepository
            .findFiltered(userId, workspaceId, null, null, PageRequest.of(0, 10))
            .getContent().stream()
            .map(IncidentResponse::from)
            .toList();

        return new ActivityFeedResponse(recentExecs, recentIncidents);
    }

    private AnalyticsSummaryResponse computeSummary(List<Execution> executions, DateWindow window) {
        long total = executions.size();
        long successful = executions.stream().filter(Execution::isSuccess).count();
        long failed = total - successful;

        double successRate = total == 0 ? 0.0 : round2((successful * 100.0) / total);
        double errorRate = total == 0 ? 0.0 : round2((failed * 100.0) / total);

        List<Long> sortedLatencies = executions.stream()
            .map(Execution::getResponseTimeMs)
            .sorted()
            .toList();

        double avg = sortedLatencies.isEmpty() ? 0.0
            : round2(sortedLatencies.stream().mapToLong(Long::longValue).average().orElse(0.0));
        long min = sortedLatencies.isEmpty() ? 0L : sortedLatencies.get(0);
        long max = sortedLatencies.isEmpty() ? 0L : sortedLatencies.get(sortedLatencies.size() - 1);

        Map<String, Long> methodDist = new LinkedHashMap<>();
        for (Execution e : executions) {
            methodDist.merge(e.getMethod().name(), 1L, Long::sum);
        }

        return new AnalyticsSummaryResponse(
            total,
            successful,
            failed,
            successRate,
            errorRate,
            avg,
            min,
            max,
            percentile(sortedLatencies, 0.50),
            percentile(sortedLatencies, 0.95),
            percentile(sortedLatencies, 0.99),
            methodDist,
            window.from(),
            window.to()
        );
    }

    private List<ResponseTimePointDto> computeResponseTimeTrend(List<Execution> executions, DateWindow window) {
        if (executions.isEmpty()) {
            return List.of();
        }
        boolean hourlyBuckets = Duration.between(window.from(), window.to()).toHours() <= 48;
        Map<Instant, List<Execution>> grouped = new TreeMap<>();

        for (Execution e : executions) {
            Instant bucket = hourlyBuckets
                ? e.getExecutedAt().truncatedTo(ChronoUnit.HOURS)
                : e.getExecutedAt().truncatedTo(ChronoUnit.DAYS);
            grouped.computeIfAbsent(bucket, k -> new ArrayList<>()).add(e);
        }

        List<ResponseTimePointDto> points = new ArrayList<>(grouped.size());
        for (Map.Entry<Instant, List<Execution>> entry : grouped.entrySet()) {
            List<Execution> list = entry.getValue();
            long count = list.size();
            long successCount = list.stream().filter(Execution::isSuccess).count();
            long errorCount = count - successCount;
            List<Long> latencies = list.stream().map(Execution::getResponseTimeMs).sorted().toList();
            double avg = round2(latencies.stream().mapToLong(Long::longValue).average().orElse(0.0));
            String label = hourlyBuckets ? HOUR_LABEL.format(entry.getKey()) : DAY_LABEL.format(entry.getKey());

            points.add(new ResponseTimePointDto(
                entry.getKey(),
                label,
                count,
                successCount,
                errorCount,
                avg,
                latencies.get(0),
                latencies.get(latencies.size() - 1),
                percentile(latencies, 0.95)
            ));
        }
        return points;
    }

    private List<StatusCodeCountDto> computeStatusCodeDistribution(List<Execution> executions) {
        if (executions.isEmpty()) {
            return List.of();
        }
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Execution e : executions) {
            String key = e.getStatusCode() != null ? String.valueOf(e.getStatusCode()) : "NETWORK_ERROR";
            counts.merge(key, 1L, Long::sum);
        }
        long total = executions.size();
        return counts.entrySet().stream()
            .sorted(Comparator.comparing(Map.Entry<String, Long>::getValue).reversed())
            .map(entry -> new StatusCodeCountDto(
                entry.getKey(),
                categorizeStatus(entry.getKey()),
                entry.getValue(),
                round2((entry.getValue() * 100.0) / total)
            ))
            .toList();
    }

    private String categorizeStatus(String code) {
        if ("NETWORK_ERROR".equals(code)) return "ERROR";
        int num = Integer.parseInt(code);
        if (num >= 200 && num < 300) return "2xx";
        if (num >= 300 && num < 400) return "3xx";
        if (num >= 400 && num < 500) return "4xx";
        if (num >= 500) return "5xx";
        return "1xx";
    }

    private List<Execution> loadExecutions(UUID userId, UUID workspaceId, DateWindow window) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        return executionRepository.findForAnalytics(userId, workspaceId, window.from(), window.to());
    }

    private List<Monitor> loadMonitors(UUID userId, UUID workspaceId) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
            return monitorRepository.findAllByOwnerIdAndWorkspaceId(userId, workspaceId);
        }
        return monitorRepository.findAllByOwnerId(userId);
    }

    private DateWindow resolveWindow(String range, Instant from, Instant to) {
        Instant now = Instant.now();
        if (from != null || to != null) {
            Instant effectiveTo = to != null ? to : now;
            Instant effectiveFrom = from != null ? from : effectiveTo.minus(24, ChronoUnit.HOURS);
            if (effectiveFrom.isAfter(effectiveTo)) {
                throw new BadRequestException("INVALID_DATE_RANGE", "'from' timestamp must be before 'to' timestamp");
            }
            return new DateWindow(effectiveFrom, effectiveTo);
        }

        String normalized = range == null ? "24h" : range.trim().toLowerCase(Locale.ROOT);
        Instant effectiveFrom = switch (normalized) {
            case "24h", "1d" -> now.minus(24, ChronoUnit.HOURS);
            case "7d" -> now.minus(7, ChronoUnit.DAYS);
            case "30d" -> now.minus(30, ChronoUnit.DAYS);
            default -> throw new BadRequestException(
                "INVALID_RANGE",
                "Supported ranges: 24h, 7d, 30d, or explicit from/to timestamps"
            );
        };
        return new DateWindow(effectiveFrom, now);
    }

    private long percentile(List<Long> sorted, double p) {
        if (sorted.isEmpty()) return 0L;
        int idx = (int) Math.ceil(p * sorted.size()) - 1;
        return sorted.get(Math.max(0, Math.min(idx, sorted.size() - 1)));
    }

    private double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }

    private record DateWindow(Instant from, Instant to) {
    }
}
