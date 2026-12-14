package com.reqnox.analytics;

import com.reqnox.analytics.dto.AnalyticsSummaryResponse;
import com.reqnox.analytics.dto.UptimeAnalyticsResponse;
import com.reqnox.analytics.service.AnalyticsService;
import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.entity.ExecutionErrorCategory;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.incident.repository.IncidentRepository;
import com.reqnox.monitor.entity.Monitor;
import com.reqnox.monitor.entity.MonitorStatus;
import com.reqnox.monitor.repository.MonitorRepository;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.workspace.service.WorkspaceService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnalyticsServiceTest {

    @Mock private ExecutionRepository executionRepository;
    @Mock private MonitorRepository monitorRepository;
    @Mock private IncidentRepository incidentRepository;
    @Mock private WorkspaceService workspaceService;

    @InjectMocks
    private AnalyticsService analyticsService;

    @Test
    void summaryShouldComputeExactPercentilesAndRates() {
        UUID userId = UUID.randomUUID();
        Instant now = Instant.now();

        List<Execution> executions = List.of(
            exec(HttpMethodType.GET, 200, true, 100L, now.minusSeconds(300), null),
            exec(HttpMethodType.GET, 200, true, 200L, now.minusSeconds(240), null),
            exec(HttpMethodType.POST, 201, true, 300L, now.minusSeconds(180), null),
            exec(HttpMethodType.GET, 500, false, 400L, now.minusSeconds(120), null),
            exec(HttpMethodType.DELETE, 204, true, 500L, now.minusSeconds(60), null)
        );

        when(executionRepository.findForAnalytics(eq(userId), eq(null), any(), any())).thenReturn(executions);

        AnalyticsSummaryResponse summary = analyticsService.getSummary(userId, null, "24h", null, null);

        assertThat(summary.totalRequests()).isEqualTo(5);
        assertThat(summary.successfulRequests()).isEqualTo(4);
        assertThat(summary.failedRequests()).isEqualTo(1);
        assertThat(summary.successRatePercentage()).isEqualTo(80.0);
        assertThat(summary.errorRatePercentage()).isEqualTo(20.0);
        assertThat(summary.minResponseTimeMs()).isEqualTo(100L);
        assertThat(summary.maxResponseTimeMs()).isEqualTo(500L);
        assertThat(summary.p50ResponseTimeMs()).isEqualTo(300L);
        assertThat(summary.p95ResponseTimeMs()).isEqualTo(500L);
        assertThat(summary.p99ResponseTimeMs()).isEqualTo(500L);
        assertThat(summary.methodDistribution()).containsEntry("GET", 3L).containsEntry("POST", 1L);
    }

    @Test
    void uptimeShouldNotTreatMissingObservationsAsSuccessfulUptime() {
        UUID userId = UUID.randomUUID();
        UUID monitorNoDataId = UUID.randomUUID();
        UUID monitorObservedId = UUID.randomUUID();

        Monitor mNoData = Monitor.builder().id(monitorNoDataId).name("Unobserved API").status(MonitorStatus.UNKNOWN).build();
        Monitor mObserved = Monitor.builder().id(monitorObservedId).name("Observed API").status(MonitorStatus.UP).build();

        when(monitorRepository.findAllByOwnerId(userId)).thenReturn(List.of(mNoData, mObserved));
        when(executionRepository.findForAnalytics(eq(userId), eq(null), any(), any())).thenReturn(List.of(
            exec(HttpMethodType.GET, 200, true, 50L, Instant.now().minusSeconds(60), monitorObservedId),
            exec(HttpMethodType.GET, 500, false, 150L, Instant.now().minusSeconds(30), monitorObservedId)
        ));
        when(incidentRepository.findByOwnerIdAndStartedAtBetween(eq(userId), any(), any())).thenReturn(List.of());

        UptimeAnalyticsResponse uptime = analyticsService.getUptimeAnalytics(userId, null, "24h", null, null);

        assertThat(uptime.hasObservations()).isTrue();
        assertThat(uptime.overallUptimePercentage()).isEqualTo(50.0);
        assertThat(uptime.monitors().get(0).uptimePercentage()).isNull(); // Missing observations != 100%
        assertThat(uptime.monitors().get(1).uptimePercentage()).isEqualTo(50.0);
    }

    private Execution exec(HttpMethodType method, int status, boolean ok, long ms, Instant at, UUID monitorId) {
        return Execution.builder()
            .id(UUID.randomUUID())
            .monitorId(monitorId)
            .executionType(monitorId != null ? ExecutionType.SCHEDULED : ExecutionType.MANUAL)
            .method(method)
            .targetUrl("https://api.example.com")
            .statusCode(status)
            .success(ok)
            .responseTimeMs(ms)
            .errorCategory(ok ? ExecutionErrorCategory.NONE : ExecutionErrorCategory.HTTP_ERROR)
            .executedAt(at)
            .build();
    }
}
