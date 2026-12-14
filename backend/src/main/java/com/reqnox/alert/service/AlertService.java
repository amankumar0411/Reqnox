package com.reqnox.alert.service;

import com.reqnox.alert.dto.AlertResponse;
import com.reqnox.alert.dto.CreateAlertRequest;
import com.reqnox.alert.dto.UpdateAlertRequest;
import com.reqnox.alert.entity.AlertChannel;
import com.reqnox.alert.entity.AlertRule;
import com.reqnox.alert.entity.ChannelType;
import com.reqnox.alert.repository.AlertChannelRepository;
import com.reqnox.alert.repository.AlertRuleRepository;
import com.reqnox.common.event.AlertEventType;
import com.reqnox.exception.BadRequestException;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.execution.service.SsrfProtectionService;
import com.reqnox.notification.service.NotificationDeliveryService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.util.CryptoService;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Manages alert channels (Email, Webhook, Discord, In-App) and event routing rules
 * with SSRF validation and AES-GCM secret encryption.
 */
@Service
@RequiredArgsConstructor
public class AlertService {

    private static final Pattern SIMPLE_EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final List<AlertEventType> DEFAULT_EVENTS = List.of(
        AlertEventType.MONITOR_DOWN,
        AlertEventType.MONITOR_RECOVERED,
        AlertEventType.INCIDENT_OPENED,
        AlertEventType.INCIDENT_RESOLVED
    );

    private final AlertChannelRepository channelRepository;
    private final AlertRuleRepository ruleRepository;
    private final WorkspaceService workspaceService;
    private final UserService userService;
    private final CryptoService cryptoService;
    private final SsrfProtectionService ssrfProtectionService;
    private final NotificationDeliveryService deliveryService;

    @Transactional(readOnly = true)
    public List<AlertResponse> listAlerts(UUID userId, UUID workspaceId) {
        List<AlertChannel> channels;
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
            channels = channelRepository.findAllByOwnerIdAndWorkspaceIdOrderByCreatedAtDesc(userId, workspaceId);
        } else {
            channels = channelRepository.findAllByOwnerIdOrderByCreatedAtDesc(userId);
        }
        return channels.stream()
            .map(ch -> AlertResponse.from(ch, ruleRepository.findAllByChannelId(ch.getId())))
            .toList();
    }

    @Transactional
    public AlertResponse createAlert(UUID userId, CreateAlertRequest request) {
        User owner = userService.findEntityById(userId);
        Workspace workspace = workspaceService.resolveWorkspaceOrPersonal(request.workspaceId(), userId);

        String trimmedTarget = request.target().trim();
        validateTarget(request.channelType(), trimmedTarget);

        AlertChannel channel = channelRepository.save(AlertChannel.builder()
            .workspace(workspace)
            .owner(owner)
            .name(request.name().trim())
            .channelType(request.channelType())
            .targetConfigEncrypted(cryptoService.encrypt(trimmedTarget))
            .targetPreview(maskTarget(request.channelType(), trimmedTarget))
            .enabled(request.enabled() == null || request.enabled())
            .build());

        List<AlertEventType> events = (request.eventTypes() == null || request.eventTypes().isEmpty())
            ? DEFAULT_EVENTS
            : request.eventTypes().stream().distinct().toList();
        int cooldown = request.cooldownSeconds() != null ? request.cooldownSeconds() : 300;

        List<AlertRule> rules = events.stream()
            .map(evt -> AlertRule.builder()
                .workspace(workspace)
                .owner(owner)
                .monitorId(request.monitorId())
                .channel(channel)
                .eventType(evt)
                .cooldownSeconds(cooldown)
                .enabled(channel.isEnabled())
                .build())
            .toList();
        ruleRepository.saveAll(rules);

        return AlertResponse.from(channel, rules);
    }

    @Transactional
    public AlertResponse updateAlert(UUID alertId, UUID userId, UpdateAlertRequest request) {
        AlertChannel channel = requireOwnedChannel(alertId, userId);

        if (request.name() != null && !request.name().isBlank()) {
            channel.setName(request.name().trim());
        }
        if (request.target() != null && !request.target().isBlank()) {
            String trimmed = request.target().trim();
            validateTarget(channel.getChannelType(), trimmed);
            channel.setTargetConfigEncrypted(cryptoService.encrypt(trimmed));
            channel.setTargetPreview(maskTarget(channel.getChannelType(), trimmed));
        }
        if (request.enabled() != null) {
            channel.setEnabled(request.enabled());
        }
        channel = channelRepository.save(channel);

        List<AlertRule> existingRules = ruleRepository.findAllByChannelId(channel.getId());
        int currentCooldown = existingRules.isEmpty() ? 300 : existingRules.get(0).getCooldownSeconds();
        UUID currentMonitorId = existingRules.stream()
            .map(AlertRule::getMonitorId)
            .filter(java.util.Objects::nonNull)
            .findFirst()
            .orElse(null);

        if (request.eventTypes() != null && !request.eventTypes().isEmpty()) {
            ruleRepository.deleteAllByChannelId(channel.getId());
            int cooldown = request.cooldownSeconds() != null ? request.cooldownSeconds() : currentCooldown;
            UUID monitorId = request.monitorId() != null ? request.monitorId() : currentMonitorId;
            AlertChannel finalChannel = channel;
            List<AlertRule> newRules = request.eventTypes().stream().distinct()
                .map(evt -> AlertRule.builder()
                    .workspace(finalChannel.getWorkspace())
                    .owner(finalChannel.getOwner())
                    .monitorId(monitorId)
                    .channel(finalChannel)
                    .eventType(evt)
                    .cooldownSeconds(cooldown)
                    .enabled(finalChannel.isEnabled())
                    .build())
                .toList();
            existingRules = ruleRepository.saveAll(newRules);
        } else {
            for (AlertRule rule : existingRules) {
                if (request.cooldownSeconds() != null) {
                    rule.setCooldownSeconds(request.cooldownSeconds());
                }
                if (request.monitorId() != null) {
                    rule.setMonitorId(request.monitorId());
                }
                if (request.enabled() != null) {
                    rule.setEnabled(request.enabled());
                }
            }
            existingRules = ruleRepository.saveAll(existingRules);
        }

        return AlertResponse.from(channel, existingRules);
    }

    @Transactional
    public void deleteAlert(UUID alertId, UUID userId) {
        AlertChannel channel = requireOwnedChannel(alertId, userId);
        channelRepository.delete(channel);
    }

    @Transactional
    public NotificationDeliveryService.DeliveryOutcome testAlert(UUID alertId, UUID userId) {
        AlertChannel channel = requireOwnedChannel(alertId, userId);
        User owner = userService.findEntityById(userId);
        return deliveryService.deliverToChannel(
            owner,
            channel,
            null,
            channel.getWorkspace().getId(),
            null,
            null,
            AlertEventType.MONITOR_DOWN,
            "[TEST] Reqnox Alert Channel Verification",
            "{\"summary\":\"This is a test alert from Reqnox confirming your notification channel works.\"}",
            1
        );
    }

    private AlertChannel requireOwnedChannel(UUID id, UUID userId) {
        return channelRepository.findByIdAndOwnerId(id, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Alert channel not found"));
    }

    private void validateTarget(ChannelType type, String target) {
        switch (type) {
            case EMAIL -> {
                if (!SIMPLE_EMAIL.matcher(target).matches()) {
                    throw new BadRequestException("INVALID_ALERT_TARGET", "Invalid email address for EMAIL alert channel");
                }
            }
            case WEBHOOK, DISCORD -> ssrfProtectionService.validateAndResolve(target);
            case IN_APP -> {
                // Any non-blank label is valid for IN_APP
            }
        }
    }

    private String maskTarget(ChannelType type, String target) {
        return switch (type) {
            case EMAIL -> {
                int at = target.indexOf('@');
                if (at <= 1) yield "***" + target.substring(Math.max(0, at));
                yield target.charAt(0) + "***" + target.substring(at);
            }
            case WEBHOOK, DISCORD -> {
                int idx = target.indexOf('/', 8);
                yield idx > 0 ? target.substring(0, idx) + "/***" : "***";
            }
            case IN_APP -> "In-App Inbox";
        };
    }
}
