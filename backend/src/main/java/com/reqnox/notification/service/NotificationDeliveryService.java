package com.reqnox.notification.service;

import com.reqnox.alert.entity.AlertChannel;
import com.reqnox.alert.entity.ChannelType;
import com.reqnox.common.event.AlertEventType;
import com.reqnox.execution.service.HttpTransport;
import com.reqnox.execution.service.SsrfProtectionService;
import com.reqnox.notification.entity.DeliveryStatus;
import com.reqnox.notification.entity.Notification;
import com.reqnox.notification.entity.NotificationLog;
import com.reqnox.notification.entity.NotificationOutbox;
import com.reqnox.notification.repository.NotificationLogRepository;
import com.reqnox.notification.repository.NotificationRepository;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.settings.entity.UserSettings;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.entity.User;
import com.reqnox.util.CryptoService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Executes actual delivery across Email, Webhook, Discord, and In-App notification channels
 * with SSRF validation on outbound webhooks and delivery log persistence.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationDeliveryService {

    private final CryptoService cryptoService;
    private final SsrfProtectionService ssrfProtectionService;
    private final HttpTransport httpTransport;
    private final JavaMailSender mailSender;
    private final NotificationRepository notificationRepository;
    private final NotificationLogRepository notificationLogRepository;
    private final UserSettingsService userSettingsService;
    private final JsonMapper jsonMapper;

    @Value("${spring.mail.username:alerts@reqnox.io}")
    private String fromAddress;

    public DeliveryOutcome deliverOutboxItem(NotificationOutbox item, int attemptNumber) {
        return deliverToChannel(
            item.getOwner(),
            item.getChannel(),
            item.getId(),
            item.getWorkspace().getId(),
            item.getMonitorId(),
            item.getIncidentId(),
            item.getEventType(),
            item.getSubject(),
            item.getPayloadJson(),
            attemptNumber
        );
    }

    public DeliveryOutcome deliverToChannel(
        User owner,
        AlertChannel channel,
        java.util.UUID outboxId,
        java.util.UUID workspaceId,
        java.util.UUID monitorId,
        java.util.UUID incidentId,
        AlertEventType eventType,
        String subject,
        String payloadJson,
        int attemptNumber
    ) {
        ChannelType type = channel.getChannelType();
        Integer responseCode = null;
        try {
            String target = cryptoService.decrypt(channel.getTargetConfigEncrypted());
            switch (type) {
                case EMAIL -> sendEmail(owner, target, subject, payloadJson);
                case WEBHOOK -> responseCode = sendWebhook(target, payloadJson);
                case DISCORD -> responseCode = sendDiscordWebhook(target, eventType, subject, payloadJson);
                case IN_APP -> saveInAppNotification(owner, workspaceId, monitorId, incidentId, eventType, subject, payloadJson);
            }
            recordLog(owner, outboxId, channel, eventType, DeliveryStatus.SENT, attemptNumber, responseCode, null);
            return new DeliveryOutcome(true, responseCode, null);
        } catch (Exception ex) {
            String errorMsg = truncate(ex.getMessage(), 1000);
            recordLog(owner, outboxId, channel, eventType, DeliveryStatus.FAILED, attemptNumber, responseCode, errorMsg);
            return new DeliveryOutcome(false, responseCode, errorMsg);
        }
    }

    private void sendEmail(User owner, String recipient, String subject, String payloadJson) {
        UserSettings settings = userSettingsService.getSettingsEntity(owner.getId());
        if (settings != null && !settings.isEmailNotificationsEnabled()) {
            log.debug("Skipping email notification for user {} because email notifications are disabled", owner.getId());
            return;
        }
        String effectiveFrom = (fromAddress == null || fromAddress.isBlank()) ? "alerts@reqnox.io" : fromAddress;
        String summary = extractSummary(payloadJson);

        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(effectiveFrom);
        msg.setTo(recipient);
        msg.setSubject(subject);
        msg.setText(subject + "\n\n" + summary + "\n\nTimestamp: " + Instant.now());
        mailSender.send(msg);
    }

    private int sendWebhook(String webhookUrl, String payloadJson) throws Exception {
        SsrfProtectionService.ValidatedDestination dest = ssrfProtectionService.validateAndResolve(webhookUrl);
        byte[] body = payloadJson.getBytes(StandardCharsets.UTF_8);

        HttpTransport.RawHttpResponse response = httpTransport.execute(new HttpTransport.TransportRequest(
            HttpMethodType.POST,
            dest.uri(),
            dest.address(),
            dest.port(),
            Map.of("Content-Type", "application/json", "User-Agent", "Reqnox-Webhook/1.0"),
            body,
            5000,
            10000,
            65536
        ));

        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("Webhook returned HTTP " + response.statusCode());
        }
        return response.statusCode();
    }

    private int sendDiscordWebhook(
        String discordUrl,
        AlertEventType eventType,
        String subject,
        String payloadJson
    ) throws Exception {
        int color = switch (eventType) {
            case MONITOR_DOWN, INCIDENT_OPENED -> 15158332; // Red
            case MONITOR_RECOVERED, INCIDENT_RESOLVED -> 3066993; // Green
            case SLOW_RESPONSE, SSL_EXPIRY_WARNING -> 15105570; // Orange
        };

        Map<String, Object> embed = new LinkedHashMap<>();
        embed.put("title", subject);
        embed.put("description", extractSummary(payloadJson));
        embed.put("color", color);
        embed.put("timestamp", Instant.now().toString());

        Map<String, Object> discordPayload = Map.of(
            "username", "Reqnox Alerts",
            "embeds", List.of(embed)
        );
        String json = jsonMapper.writeValueAsString(discordPayload);
        return sendWebhook(discordUrl, json);
    }

    private void saveInAppNotification(
        User owner,
        java.util.UUID workspaceId,
        java.util.UUID monitorId,
        java.util.UUID incidentId,
        AlertEventType eventType,
        String subject,
        String payloadJson
    ) {
        notificationRepository.save(Notification.builder()
            .user(owner)
            .workspaceId(workspaceId)
            .monitorId(monitorId)
            .incidentId(incidentId)
            .eventType(eventType)
            .title(truncate(subject, 255))
            .message(truncate(extractSummary(payloadJson), 1000))
            .read(false)
            .build());
    }

    private void recordLog(
        User owner,
        java.util.UUID outboxId,
        AlertChannel channel,
        AlertEventType eventType,
        DeliveryStatus status,
        int attemptNumber,
        Integer responseCode,
        String errorMessage
    ) {
        notificationLogRepository.save(NotificationLog.builder()
            .owner(owner)
            .outboxId(outboxId)
            .channelId(channel.getId())
            .channelType(channel.getChannelType())
            .eventType(eventType)
            .deliveryStatus(status)
            .attemptNumber(attemptNumber)
            .responseCode(responseCode)
            .errorMessage(errorMessage)
            .build());
    }

    private String extractSummary(String payloadJson) {
        try {
            JsonNode node = jsonMapper.readTree(payloadJson);
            String summary = node.path("summary").asString("");
            String targetUrl = node.path("targetUrl").asString("");
            return targetUrl.isBlank() ? summary : summary + "\nTarget: " + targetUrl;
        } catch (Exception ex) {
            return payloadJson;
        }
    }

    private String truncate(String s, int max) {
        if (s == null || s.length() <= max) return s;
        return s.substring(0, max);
    }

    public record DeliveryOutcome(boolean success, Integer responseCode, String errorMessage) {
    }
}
