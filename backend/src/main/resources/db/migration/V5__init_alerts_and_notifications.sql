CREATE TABLE alert_channels (
    id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    name VARCHAR(120) NOT NULL,
    channel_type VARCHAR(20) NOT NULL,
    target_config_encrypted TEXT NOT NULL,
    target_preview VARCHAR(255) NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_alert_channels PRIMARY KEY (id),
    CONSTRAINT fk_alert_channels_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_channels_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE alert_rules (
    id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    monitor_id VARCHAR(36) NULL,
    channel_id VARCHAR(36) NOT NULL,
    event_type VARCHAR(40) NOT NULL,
    cooldown_seconds INT NOT NULL DEFAULT 300,
    last_triggered_at TIMESTAMP(6) NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_alert_rules PRIMARY KEY (id),
    CONSTRAINT fk_alert_rules_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_rules_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_rules_monitor FOREIGN KEY (monitor_id) REFERENCES monitors (id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_rules_channel FOREIGN KEY (channel_id) REFERENCES alert_channels (id) ON DELETE CASCADE
);

CREATE TABLE notification_outbox (
    id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    channel_id VARCHAR(36) NOT NULL,
    rule_id VARCHAR(36) NULL,
    monitor_id VARCHAR(36) NULL,
    incident_id VARCHAR(36) NULL,
    event_type VARCHAR(40) NOT NULL,
    dedup_key VARCHAR(180) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    payload_json TEXT NOT NULL,
    status VARCHAR(20) NOT NULL,
    attempt_count INT NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMP(6) NOT NULL,
    last_error VARCHAR(1000) NULL,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_notification_outbox PRIMARY KEY (id),
    CONSTRAINT fk_outbox_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_outbox_channel FOREIGN KEY (channel_id) REFERENCES alert_channels (id) ON DELETE CASCADE
);

CREATE TABLE notifications (
    id VARCHAR(36) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NULL,
    monitor_id VARCHAR(36) NULL,
    incident_id VARCHAR(36) NULL,
    event_type VARCHAR(40) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMP(6) NULL,
    created_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_notifications PRIMARY KEY (id),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE notification_logs (
    id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    outbox_id VARCHAR(36) NULL,
    channel_id VARCHAR(36) NULL,
    channel_type VARCHAR(20) NOT NULL,
    event_type VARCHAR(40) NOT NULL,
    delivery_status VARCHAR(20) NOT NULL,
    attempt_number INT NOT NULL,
    response_code INT NULL,
    error_message VARCHAR(1000) NULL,
    delivered_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_notification_logs PRIMARY KEY (id),
    CONSTRAINT fk_notification_logs_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX idx_alert_channels_owner ON alert_channels (owner_id);
CREATE INDEX idx_alert_rules_owner_event ON alert_rules (owner_id, event_type, enabled);
CREATE INDEX idx_outbox_status_next_attempt ON notification_outbox (status, next_attempt_at);
CREATE INDEX idx_outbox_dedup_key ON notification_outbox (dedup_key);
CREATE INDEX idx_notifications_user_read ON notifications (user_id, is_read, created_at);
CREATE INDEX idx_notification_logs_status_delivered ON notification_logs (delivery_status, delivered_at);
