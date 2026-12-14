package com.reqnox.notification;

import com.reqnox.alert.entity.AlertChannel;
import com.reqnox.alert.entity.AlertRule;
import com.reqnox.alert.entity.ChannelType;
import com.reqnox.alert.repository.AlertRuleRepository;
import com.reqnox.common.event.AlertEventType;
import com.reqnox.common.event.MonitoringAlertEvent;
import com.reqnox.execution.service.HttpTransport;
import com.reqnox.execution.service.SsrfProtectionService;
import com.reqnox.notification.entity.DeliveryStatus;
import com.reqnox.notification.entity.Notification;
import com.reqnox.notification.entity.NotificationLog;
import com.reqnox.notification.entity.NotificationOutbox;
import com.reqnox.notification.entity.OutboxStatus;
import com.reqnox.notification.repository.NotificationLogRepository;
import com.reqnox.notification.repository.NotificationOutboxRepository;
import com.reqnox.notification.repository.NotificationRepository;
import com.reqnox.notification.service.NotificationDeliveryService;
import com.reqnox.notification.service.NotificationOutboxService;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.util.CryptoService;
import com.reqnox.workspace.entity.Workspace;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.json.JsonMapper;

import java.net.InetAddress;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationOutboxServiceTest {

    @Mock private AlertRuleRepository alertRuleRepository;
    @Mock private NotificationOutboxRepository outboxRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private NotificationLogRepository notificationLogRepository;
    @Mock private HttpTransport httpTransport;
    @Mock private JavaMailSender mailSender;
    @Mock private UserService userService;
    @Mock private UserSettingsService userSettingsService;

    private CryptoService cryptoService;
    private NotificationDeliveryService deliveryService;
    private NotificationOutboxService outboxService;

    @BeforeEach
    void setUp() {
        cryptoService = new CryptoService("dGVzdC1hZXMtZ2NtLWtleS0zMi1ieXRlcy1sb25nISE=");
        SsrfProtectionService ssrf = new SsrfProtectionService(
            host -> new InetAddress[]{InetAddress.getByAddress(host, new byte[]{93, (byte) 184, (byte) 216, 34})}
        );
        JsonMapper mapper = JsonMapper.builder().build();
        deliveryService = new NotificationDeliveryService(
            cryptoService, ssrf, httpTransport, mailSender,
            notificationRepository, notificationLogRepository, userSettingsService, mapper
        );
        outboxService = new NotificationOutboxService(
            alertRuleRepository, outboxRepository, notificationRepository,
            notificationLogRepository, deliveryService, userService, userSettingsService, mapper
        );
        ReflectionTestUtils.setField(outboxService, "maxDeliveryAttempts", 3);
    }

    @Test
    void onMonitoringAlertShouldRespectCooldownAndEnqueueOutbox() {
        UUID userId = UUID.randomUUID();
        UUID wsId = UUID.randomUUID();
        UUID monId = UUID.randomUUID();
        User owner = User.builder().id(userId).email("u@reqnox.io").build();
        Workspace ws = Workspace.builder().id(wsId).owner(owner).name("Personal").build();
        AlertChannel discord = AlertChannel.builder()
            .id(UUID.randomUUID())
            .workspace(ws)
            .owner(owner)
            .name("Discord")
            .channelType(ChannelType.DISCORD)
            .targetConfigEncrypted(cryptoService.encrypt("https://discord.com/api/webhooks/1/abc"))
            .enabled(true)
            .build();

        AlertRule activeRule = AlertRule.builder()
            .id(UUID.randomUUID()).workspace(ws).owner(owner).channel(discord)
            .eventType(AlertEventType.MONITOR_DOWN).cooldownSeconds(300).enabled(true).build();
        AlertRule cooledDownRule = AlertRule.builder()
            .id(UUID.randomUUID()).workspace(ws).owner(owner).channel(discord)
            .eventType(AlertEventType.MONITOR_DOWN).cooldownSeconds(300)
            .lastTriggeredAt(Instant.now().minusSeconds(60)).enabled(true).build();

        when(userService.findEntityById(userId)).thenReturn(owner);
        when(userSettingsService.getSettingsEntity(userId)).thenReturn(null);
        when(alertRuleRepository.findMatchingActiveRules(userId, wsId, monId, AlertEventType.MONITOR_DOWN))
            .thenReturn(List.of(activeRule, cooledDownRule));
        when(outboxRepository.existsByDedupKeyAndCreatedAtAfter(any(), any())).thenReturn(false);

        outboxService.onMonitoringAlert(new MonitoringAlertEvent(
            userId, wsId, monId, "Auth API", "https://api.example.com/auth",
            null, AlertEventType.MONITOR_DOWN, "[DOWN] Auth API", "HTTP 503", 503, 120L, Instant.now()
        ));

        verify(notificationRepository, times(1)).save(any(Notification.class));
        verify(outboxRepository, times(1)).save(any(NotificationOutbox.class));
    }

    @Test
    void processOutboxShouldDeliverEmailAndDiscordAndRecordLogs() throws Exception {
        User owner = User.builder().id(UUID.randomUUID()).email("u@reqnox.io").build();
        Workspace ws = Workspace.builder().id(UUID.randomUUID()).owner(owner).name("Personal").build();

        AlertChannel emailCh = AlertChannel.builder()
            .id(UUID.randomUUID()).workspace(ws).owner(owner).name("Email")
            .channelType(ChannelType.EMAIL)
            .targetConfigEncrypted(cryptoService.encrypt("ops@reqnox.io")).enabled(true).build();
        AlertChannel discordCh = AlertChannel.builder()
            .id(UUID.randomUUID()).workspace(ws).owner(owner).name("Discord")
            .channelType(ChannelType.DISCORD)
            .targetConfigEncrypted(cryptoService.encrypt("https://discord.com/api/webhooks/1/abc")).enabled(true).build();

        NotificationOutbox emailItem = NotificationOutbox.builder()
            .id(UUID.randomUUID()).owner(owner).workspace(ws).channel(emailCh)
            .eventType(AlertEventType.MONITOR_DOWN).dedupKey("k1").subject("[DOWN] Test")
            .payloadJson("{\"summary\":\"Down\"}").status(OutboxStatus.PENDING)
            .attemptCount(0).nextAttemptAt(Instant.now()).build();
        NotificationOutbox discordItem = NotificationOutbox.builder()
            .id(UUID.randomUUID()).owner(owner).workspace(ws).channel(discordCh)
            .eventType(AlertEventType.MONITOR_DOWN).dedupKey("k2").subject("[DOWN] Test")
            .payloadJson("{\"summary\":\"Down\"}").status(OutboxStatus.PENDING)
            .attemptCount(0).nextAttemptAt(Instant.now()).build();

        when(outboxRepository.findDueOutboxItems(any(), any(), eq(PageRequest.of(0, 25))))
            .thenReturn(List.of(emailItem, discordItem));
        when(httpTransport.execute(any())).thenReturn(new HttpTransport.RawHttpResponse(
            204, Map.of(), new byte[0], null, 0L, null
        ));

        outboxService.processOutbox();

        assertThat(emailItem.getStatus()).isEqualTo(OutboxStatus.SENT);
        assertThat(discordItem.getStatus()).isEqualTo(OutboxStatus.SENT);
        verify(mailSender, times(1)).send(any(SimpleMailMessage.class));

        ArgumentCaptor<NotificationLog> logCaptor = ArgumentCaptor.forClass(NotificationLog.class);
        verify(notificationLogRepository, times(2)).save(logCaptor.capture());
        assertThat(logCaptor.getAllValues()).allMatch(l -> l.getDeliveryStatus() == DeliveryStatus.SENT);
    }
}
