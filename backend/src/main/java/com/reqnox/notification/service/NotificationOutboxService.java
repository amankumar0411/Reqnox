package com.reqnox.notification.service;

import com.reqnox.alert.entity.AlertRule;
import com.reqnox.alert.repository.AlertRuleRepository;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.common.event.MonitoringAlertEvent;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.notification.dto.NotificationInboxResponse;
import com.reqnox.notification.dto.NotificationLogResponse;
import com.reqnox.notification.dto.NotificationResponse;
import com.reqnox.notification.entity.Notification;
import com.reqnox.notification.entity.NotificationOutbox;
import com.reqnox.notification.entity.OutboxStatus;
import com.reqnox.notification.repository.NotificationLogRepository;
import com.reqnox.notification.repository.NotificationOutboxRepository;
import com.reqnox.notification.repository.NotificationRepository;
import com.reqnox.settings.entity.UserSettings;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Handles transactional alert outbox enqueueing (with cooldown & deduplication),
 * outbox retry processing, and user in-app notification inbox management.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationOutboxService {

    private final AlertRuleRepository alertRuleRepository;
    private final NotificationOutboxRepository outboxRepository;
    private final NotificationRepository notificationRepository;
    private final NotificationLogRepository notificationLogRepository;
    private final NotificationDeliveryService deliveryService;
    private final UserService userService;
    private final UserSettingsService userSettingsService;
    private final JsonMapper jsonMapper;

    @Value("${reqnox.notifications.max-delivery-attempts:5}")
    private int maxDeliveryAttempts;

    /**
     * Enqueues outbox items transactionally when a monitor or incident emits an alert event.
     */
    @EventListener
    @Transactional
    public void onMonitoringAlert(MonitoringAlertEvent event) {
        User owner = userService.findEntityById(event.ownerId());
        UserSettings settings = userSettingsService.getSettingsEntity(event.ownerId());

        // Always create an in-app notification if user preference is enabled
        if (settings == null || settings.isInAppNotificationsEnabled()) {
            notificationRepository.save(Notification.builder()
                .user(owner)
                .workspaceId(event.workspaceId())
                .monitorId(event.monitorId())
                .incidentId(event.incidentId())
                .eventType(event.eventType())
                .title(truncate(event.subject(), 255))
                .message(truncate(event.summary(), 1000))
                .read(false)
                .build());
        }

        List<AlertRule> rules = alertRuleRepository.findMatchingActiveRules(
            event.ownerId(),
            event.workspaceId(),
            event.monitorId(),
            event.eventType()
        );

        Instant now = Instant.now();
        String safePayload = buildSafePayloadJson(event);

        for (AlertRule rule : rules) {
            if (rule.getLastTriggeredAt() != null
                && rule.getLastTriggeredAt().plusSeconds(rule.getCooldownSeconds()).isAfter(now)) {
                continue;
            }

            String dedupKey = event.eventType().name() + ":" + event.monitorId() + ":" + rule.getChannel().getId();
            Instant dedupCutoff = now.minusSeconds(Math.max(60, rule.getCooldownSeconds()));
            if (outboxRepository.existsByDedupKeyAndCreatedAtAfter(dedupKey, dedupCutoff)) {
                continue;
            }

            rule.setLastTriggeredAt(now);
            alertRuleRepository.save(rule);

            outboxRepository.save(NotificationOutbox.builder()
                .owner(owner)
                .workspace(rule.getWorkspace())
                .channel(rule.getChannel())
                .ruleId(rule.getId())
                .monitorId(event.monitorId())
                .incidentId(event.incidentId())
                .eventType(event.eventType())
                .dedupKey(dedupKey)
                .subject(truncate(event.subject(), 255))
                .payloadJson(safePayload)
                .status(OutboxStatus.PENDING)
                .attemptCount(0)
                .nextAttemptAt(now)
                .build());
        }
    }

    @Scheduled(fixedDelayString = "${reqnox.notifications.outbox-poll-interval-ms:5000}")
    @Transactional
    public void processOutbox() {
        Instant now = Instant.now();
        List<NotificationOutbox> due = outboxRepository.findDueOutboxItems(
            List.of(OutboxStatus.PENDING, OutboxStatus.FAILED),
            now,
            PageRequest.of(0, 25)
        );

        for (NotificationOutbox item : due) {
            int attempt = item.getAttemptCount() + 1;
            item.setStatus(OutboxStatus.PROCESSING);
            item.setAttemptCount(attempt);
            outboxRepository.save(item);

            NotificationDeliveryService.DeliveryOutcome outcome = deliveryService.deliverOutboxItem(item, attempt);
            if (outcome.success()) {
                item.setStatus(OutboxStatus.SENT);
                item.setLastError(null);
            } else {
                item.setLastError(outcome.errorMessage());
                if (attempt >= maxDeliveryAttempts) {
                    item.setStatus(OutboxStatus.DEAD);
                } else {
                    item.setStatus(OutboxStatus.FAILED);
                    long backoffSeconds = Math.min(300L, 10L * (1L << (attempt - 1)));
                    item.setNextAttemptAt(now.plusSeconds(backoffSeconds));
                }
            }
            outboxRepository.save(item);
        }
    }

    @Transactional(readOnly = true)
    public NotificationInboxResponse getInbox(UUID userId, boolean unreadOnly, Pageable pageable) {
        long unreadCount = notificationRepository.countByUserIdAndReadFalse(userId);
        Page<NotificationResponse> page = notificationRepository
            .findByUserFiltered(userId, unreadOnly, pageable)
            .map(NotificationResponse::from);
        return new NotificationInboxResponse(unreadCount, PagedResponse.from(page));
    }

    @Transactional
    public NotificationResponse markAsRead(UUID notificationId, UUID userId) {
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(Instant.now());
            notification = notificationRepository.save(notification);
        }
        return NotificationResponse.from(notification);
    }

    @Transactional
    public int markAllAsRead(UUID userId) {
        return notificationRepository.markAllReadByUserId(userId, Instant.now());
    }

    @Transactional(readOnly = true)
    public PagedResponse<NotificationLogResponse> listDeliveryLogs(UUID userId, Pageable pageable) {
        return PagedResponse.from(
            notificationLogRepository.findByOwnerIdOrderByDeliveredAtDesc(userId, pageable)
                .map(NotificationLogResponse::from)
        );
    }

    private String buildSafePayloadJson(MonitoringAlertEvent event) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("eventType", event.eventType().name());
        payload.put("monitorId", event.monitorId() != null ? event.monitorId().toString() : null);
        payload.put("monitorName", event.monitorName());
        payload.put("targetUrl", event.targetUrl());
        payload.put("incidentId", event.incidentId() != null ? event.incidentId().toString() : null);
        payload.put("subject", event.subject());
        payload.put("summary", event.summary());
        payload.put("statusCode", event.statusCode());
        payload.put("responseTimeMs", event.responseTimeMs());
        payload.put("occurredAt", event.occurredAt().toString());
        return jsonMapper.writeValueAsString(payload);
    }

    private String truncate(String s, int max) {
        if (s == null || s.length() <= max) return s;
        return s.substring(0, max);
    }
}
