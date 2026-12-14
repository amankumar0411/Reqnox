package com.reqnox.monitor;

import com.reqnox.common.event.MonitoringAlertEvent;
import com.reqnox.execution.dto.ExecutionResponse;
import com.reqnox.execution.entity.ExecutionErrorCategory;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.execution.service.HttpExecutionService;
import com.reqnox.incident.entity.Incident;
import com.reqnox.incident.entity.IncidentStatus;
import com.reqnox.incident.repository.IncidentRepository;
import com.reqnox.incident.service.IncidentService;
import com.reqnox.monitor.entity.Monitor;
import com.reqnox.monitor.entity.MonitorStatus;
import com.reqnox.monitor.repository.MonitorRepository;
import com.reqnox.monitor.service.MonitorExecutionService;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.scheduler.MonitorSchedulerService;
import com.reqnox.user.entity.User;
import com.reqnox.util.CryptoService;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MonitorSchedulerAndIncidentTest {

    @Mock private MonitorRepository monitorRepository;
    @Mock private HttpExecutionService httpExecutionService;
    @Mock private IncidentRepository incidentRepository;
    @Mock private WorkspaceService workspaceService;
    @Mock private ApplicationEventPublisher eventPublisher;

    private IncidentService incidentService;
    private MonitorExecutionService monitorExecutionService;

    @BeforeEach
    void setUp() {
        incidentService = new IncidentService(incidentRepository, workspaceService, eventPublisher);
        monitorExecutionService = new MonitorExecutionService(
            monitorRepository,
            httpExecutionService,
            incidentService,
            new CryptoService("dGVzdC1hZXMtZ2NtLWtleS0zMi1ieXRlcy1sb25nISE="),
            JsonMapper.builder().build(),
            eventPublisher
        );
        ReflectionTestUtils.setField(monitorExecutionService, "maxRetries", 1);
        ReflectionTestUtils.setField(monitorExecutionService, "leaseDurationSeconds", 120L);
    }

    @Test
    void schedulerShouldSkipExecutionWhenAtomicLeaseClaimReturnsZero() {
        UUID dueId1 = UUID.randomUUID();
        UUID dueId2 = UUID.randomUUID();

        MonitorExecutionService execMock = mock(MonitorExecutionService.class);
        TransactionTemplate txTemplate = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                return action.doInTransaction(mock(TransactionStatus.class));
            }
        };

        MonitorSchedulerService scheduler = new MonitorSchedulerService(
            monitorRepository,
            execMock,
            txTemplate,
            Runnable::run
        );
        ReflectionTestUtils.setField(scheduler, "leaseDurationSeconds", 120L);

        when(monitorRepository.findDueMonitorIds(any(Instant.class), eq(PageRequest.of(0, 50))))
            .thenReturn(List.of(dueId1, dueId2));
        when(monitorRepository.claimDueMonitor(eq(dueId1), any(), any(), any())).thenReturn(1);
        when(monitorRepository.claimDueMonitor(eq(dueId2), any(), any(), any())).thenReturn(0);

        scheduler.pollAndDispatchDueMonitors();

        verify(execMock, times(1)).executeScheduledMonitor(eq(dueId1), any());
        verify(execMock, times(0)).executeScheduledMonitor(eq(dueId2), any());
    }

    @Test
    void monitorShouldRetryTransitionToDownOpenIncidentWithoutDuplicateAndResolveOnRecovery() {
        User owner = User.builder().id(UUID.randomUUID()).email("u@reqnox.io").build();
        Workspace ws = Workspace.builder().id(UUID.randomUUID()).owner(owner).name("Personal").build();
        Monitor monitor = Monitor.builder()
            .id(UUID.randomUUID())
            .owner(owner)
            .workspace(ws)
            .name("Checkout API")
            .method(HttpMethodType.GET)
            .url("https://api.example.com/health")
            .bodyType(BodyType.NONE)
            .authType(AuthType.NONE)
            .intervalSeconds(60)
            .timeoutMs(5000)
            .followRedirects(true)
            .expectedStatusCode(200)
            .failureThreshold(2)
            .recoveryThreshold(2)
            .consecutiveFailures(1)
            .consecutiveSuccesses(0)
            .enabled(true)
            .status(MonitorStatus.DEGRADED)
            .notifyOnDown(true)
            .notifyOnRecovery(true)
            .nextRunAt(Instant.now())
            .build();

        when(monitorRepository.findById(monitor.getId())).thenReturn(Optional.of(monitor));
        when(monitorRepository.save(any(Monitor.class))).thenAnswer(inv -> inv.getArgument(0));
        when(incidentRepository.findFirstByMonitorIdAndStatusInOrderByStartedAtDesc(eq(monitor.getId()), any()))
            .thenReturn(Optional.empty());
        when(incidentRepository.save(any(Incident.class))).thenAnswer(inv -> {
            Incident inc = inv.getArgument(0);
            if (inc.getId() == null) inc.setId(UUID.randomUUID());
            return inc;
        });

        // Scheduled check + 1 retry both fail -> crosses failureThreshold=2 -> DOWN + Incident OPEN
        when(httpExecutionService.executeInternal(any(), any(), any(), any(), any(), any()))
            .thenReturn(new ExecutionResponse(
                UUID.randomUUID(), null, monitor.getId(), ExecutionType.SCHEDULED,
                HttpMethodType.GET, monitor.getUrl(), 503, false, 120, 0, null,
                Map.of(), null, List.of(), 0, 1, ExecutionErrorCategory.HTTP_ERROR, "HTTP 503", false, null, Instant.now()
            ));

        monitorExecutionService.executeScheduledMonitor(monitor.getId(), "worker-1");

        assertThat(monitor.getStatus()).isEqualTo(MonitorStatus.DOWN);
        assertThat(monitor.getConsecutiveFailures()).isEqualTo(2);
        verify(httpExecutionService, times(1)).executeInternal(any(), any(), any(), any(), eq(ExecutionType.SCHEDULED), any());
        verify(httpExecutionService, times(1)).executeInternal(any(), any(), any(), any(), eq(ExecutionType.RETRY), any());
        verify(eventPublisher, times(2)).publishEvent(any(MonitoringAlertEvent.class)); // INCIDENT_OPENED + MONITOR_DOWN

        // Now simulate 2 consecutive successful checks -> recoveryThreshold=2 -> UP + Incident RESOLVED
        Incident openIncident = Incident.builder()
            .id(UUID.randomUUID())
            .monitor(monitor)
            .workspace(ws)
            .owner(owner)
            .title("Checkout API is DOWN")
            .status(IncidentStatus.OPEN)
            .startedAt(Instant.now().minusSeconds(120))
            .failureCount(2)
            .build();
        when(incidentRepository.findFirstByMonitorIdAndStatusInOrderByStartedAtDesc(eq(monitor.getId()), any()))
            .thenReturn(Optional.of(openIncident));

        AtomicInteger callCount = new AtomicInteger();
        when(httpExecutionService.executeInternal(any(), any(), any(), any(), any(), any()))
            .thenAnswer(inv -> {
                callCount.incrementAndGet();
                return new ExecutionResponse(
                    UUID.randomUUID(), null, monitor.getId(), ExecutionType.SCHEDULED,
                    HttpMethodType.GET, monitor.getUrl(), 200, true, 45, 10, "application/json",
                    Map.of(), null, List.of(), 1, 0, ExecutionErrorCategory.NONE, null, false, null, Instant.now()
                );
            });

        monitorExecutionService.executeScheduledMonitor(monitor.getId(), "worker-1");
        assertThat(monitor.getStatus()).isEqualTo(MonitorStatus.DOWN); // 1 of 2 successes

        monitorExecutionService.executeScheduledMonitor(monitor.getId(), "worker-1");
        assertThat(monitor.getStatus()).isEqualTo(MonitorStatus.UP); // Recovered!
        assertThat(openIncident.getStatus()).isEqualTo(IncidentStatus.RESOLVED);
        assertThat(openIncident.getResolvedAt()).isNotNull();
    }
}
