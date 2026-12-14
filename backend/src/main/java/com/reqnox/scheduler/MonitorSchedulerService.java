package com.reqnox.scheduler;

import com.reqnox.monitor.repository.MonitorRepository;
import com.reqnox.monitor.service.MonitorExecutionService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executor;

/**
 * Persistent database-driven monitoring scheduler using atomic expiring leases
 * and bounded worker execution to prevent duplicate or overlapping checks.
 */
@Slf4j
@Service
public class MonitorSchedulerService {

    private static final int BATCH_SIZE = 50;

    private final MonitorRepository monitorRepository;
    private final MonitorExecutionService monitorExecutionService;
    private final TransactionTemplate transactionTemplate;
    private final Executor monitoringWorkerExecutor;
    private final String workerId = "reqnox-" + UUID.randomUUID().toString().substring(0, 8);

    @Value("${reqnox.monitoring.lease-duration-seconds:120}")
    private long leaseDurationSeconds;

    public MonitorSchedulerService(
        MonitorRepository monitorRepository,
        MonitorExecutionService monitorExecutionService,
        TransactionTemplate transactionTemplate,
        @Qualifier("monitoringWorkerExecutor") Executor monitoringWorkerExecutor
    ) {
        this.monitorRepository = monitorRepository;
        this.monitorExecutionService = monitorExecutionService;
        this.transactionTemplate = transactionTemplate;
        this.monitoringWorkerExecutor = monitoringWorkerExecutor;
    }

    @Scheduled(fixedDelayString = "${reqnox.monitoring.scheduler-poll-interval-ms:5000}")
    public void pollAndDispatchDueMonitors() {
        Instant now = Instant.now();
        List<UUID> dueIds = monitorRepository.findDueMonitorIds(now, PageRequest.of(0, BATCH_SIZE));
        for (UUID monitorId : dueIds) {
            boolean claimed = Boolean.TRUE.equals(transactionTemplate.execute(status ->
                monitorRepository.claimDueMonitor(
                    monitorId,
                    workerId,
                    now,
                    now.plusSeconds(leaseDurationSeconds)
                ) > 0
            ));

            if (claimed) {
                monitoringWorkerExecutor.execute(() -> {
                    try {
                        monitorExecutionService.executeScheduledMonitor(monitorId, workerId);
                    } catch (Exception ex) {
                        log.error("Worker {} failed executing monitor {}: {}", workerId, monitorId, ex.getMessage());
                    }
                });
            }
        }
    }
}
