CREATE TABLE monitors (
    id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    request_id VARCHAR(36) NULL,
    environment_id VARCHAR(36) NULL,
    name VARCHAR(150) NOT NULL,
    method VARCHAR(10) NOT NULL,
    url VARCHAR(2048) NOT NULL,
    headers_json TEXT NULL,
    body_type VARCHAR(30) NOT NULL,
    raw_body TEXT NULL,
    auth_type VARCHAR(30) NOT NULL,
    auth_config_encrypted TEXT NULL,
    interval_seconds INT NOT NULL,
    timeout_ms INT NOT NULL DEFAULT 10000,
    follow_redirects BOOLEAN NOT NULL DEFAULT TRUE,
    expected_status_code INT NOT NULL DEFAULT 200,
    max_response_time_ms INT NULL,
    failure_threshold INT NOT NULL DEFAULT 2,
    recovery_threshold INT NOT NULL DEFAULT 2,
    consecutive_failures INT NOT NULL DEFAULT 0,
    consecutive_successes INT NOT NULL DEFAULT 0,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL,
    notify_on_down BOOLEAN NOT NULL DEFAULT TRUE,
    notify_on_recovery BOOLEAN NOT NULL DEFAULT TRUE,
    notify_on_slow_response BOOLEAN NOT NULL DEFAULT FALSE,
    check_ssl_expiry BOOLEAN NOT NULL DEFAULT FALSE,
    ssl_expiry_warning_days INT NOT NULL DEFAULT 14,
    next_run_at TIMESTAMP(6) NOT NULL,
    last_run_at TIMESTAMP(6) NULL,
    last_status_change_at TIMESTAMP(6) NULL,
    last_response_time_ms BIGINT NULL,
    locked_until TIMESTAMP(6) NULL,
    locked_by VARCHAR(100) NULL,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_monitors PRIMARY KEY (id),
    CONSTRAINT fk_monitors_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_monitors_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_monitors_request FOREIGN KEY (request_id) REFERENCES api_requests (id) ON DELETE SET NULL,
    CONSTRAINT fk_monitors_environment FOREIGN KEY (environment_id) REFERENCES environments (id) ON DELETE SET NULL
);

ALTER TABLE executions
    ADD CONSTRAINT fk_executions_monitor FOREIGN KEY (monitor_id) REFERENCES monitors (id) ON DELETE SET NULL;

CREATE TABLE incidents (
    id VARCHAR(36) NOT NULL,
    monitor_id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    title VARCHAR(255) NOT NULL,
    error_description VARCHAR(1000) NULL,
    severity VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    failure_count INT NOT NULL DEFAULT 1,
    started_at TIMESTAMP(6) NOT NULL,
    acknowledged_at TIMESTAMP(6) NULL,
    resolved_at TIMESTAMP(6) NULL,
    downtime_seconds BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_incidents PRIMARY KEY (id),
    CONSTRAINT fk_incidents_monitor FOREIGN KEY (monitor_id) REFERENCES monitors (id) ON DELETE CASCADE,
    CONSTRAINT fk_incidents_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_incidents_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX idx_monitors_enabled_next_run ON monitors (enabled, next_run_at);
CREATE INDEX idx_monitors_owner_id ON monitors (owner_id);
CREATE INDEX idx_monitors_workspace_id ON monitors (workspace_id);
CREATE INDEX idx_incidents_status ON incidents (status);
CREATE INDEX idx_incidents_monitor_status ON incidents (monitor_id, status);
CREATE INDEX idx_incidents_owner_started ON incidents (owner_id, started_at);
