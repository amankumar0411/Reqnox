package com.reqnox.notification.entity;

import com.reqnox.alert.entity.ChannelType;
import com.reqnox.common.event.AlertEventType;
import com.reqnox.user.entity.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notification_logs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NotificationLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", nullable = false, updatable = false, length = 36)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "outbox_id", length = 36)
    private UUID outboxId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "channel_id", length = 36)
    private UUID channelId;

    @Enumerated(EnumType.STRING)
    @Column(name = "channel_type", nullable = false, length = 20)
    private ChannelType channelType;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 40)
    private AlertEventType eventType;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_status", nullable = false, length = 20)
    private DeliveryStatus deliveryStatus;

    @Column(name = "attempt_number", nullable = false)
    private int attemptNumber;

    @Column(name = "response_code")
    private Integer responseCode;

    @Column(name = "error_message", length = 1000)
    private String errorMessage;

    @Column(name = "delivered_at", nullable = false)
    private Instant deliveredAt;

    @PrePersist
    void onCreate() {
        if (this.deliveredAt == null) {
            this.deliveredAt = Instant.now();
        }
    }
}
