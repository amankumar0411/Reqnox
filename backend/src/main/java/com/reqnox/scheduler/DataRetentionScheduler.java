package com.reqnox.scheduler;

import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.notification.repository.NotificationLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

/**
 * Periodically purges expired execution records and notification delivery logs
 * according to configured retention windows.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DataRetentionScheduler {

    private final ExecutionRepository executionRepository;
    private final NotificationLogRepository notificationLogRepository;

    @Value("${reqnox.retention.execution-days:30}")
    private long executionRetentionDays;

    @Value("${reqnox.retention.notification-log-days:30}")
    private long notificationLogRetentionDays;

    @Scheduled(cron = "${reqnox.retention.cleanup-cron:0 0 3 * * *}")
    @Transactional
    public void purgeExpiredData() {
        Instant now = Instant.now();
        Instant execCutoff = now.minus(executionRetentionDays, ChronoUnit.DAYS);
        Instant logCutoff = now.minus(notificationLogRetentionDays, ChronoUnit.DAYS);

        int deletedExecutions = executionRepository.deleteOlderThan(execCutoff);
        int deletedLogs = notificationLogRepository.deleteOlderThan(logCutoff);

        if (deletedExecutions > 0 || deletedLogs > 0) {
            log.info("Data retention cleanup removed {} executions and {} notification logs",
                deletedExecutions, deletedLogs);
        }
    }
}
