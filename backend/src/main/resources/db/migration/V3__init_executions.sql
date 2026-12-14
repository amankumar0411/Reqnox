CREATE TABLE executions (
    id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    request_id VARCHAR(36) NULL,
    monitor_id VARCHAR(36) NULL,
    execution_type VARCHAR(20) NOT NULL,
    request_name VARCHAR(180) NULL,
    method VARCHAR(10) NOT NULL,
    target_url VARCHAR(2048) NOT NULL,
    status_code INT NULL,
    success BOOLEAN NOT NULL,
    response_time_ms BIGINT NOT NULL,
    response_size_bytes BIGINT NOT NULL DEFAULT 0,
    content_type VARCHAR(255) NULL,
    response_headers_json TEXT NULL,
    response_body TEXT NULL,
    assertions_passed INT NOT NULL DEFAULT 0,
    assertions_failed INT NOT NULL DEFAULT 0,
    assertions_result_json TEXT NULL,
    error_category VARCHAR(40) NULL,
    error_message VARCHAR(1000) NULL,
    timed_out BOOLEAN NOT NULL DEFAULT FALSE,
    executed_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_executions PRIMARY KEY (id),
    CONSTRAINT fk_executions_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_executions_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_executions_request FOREIGN KEY (request_id) REFERENCES api_requests (id) ON DELETE SET NULL
);

CREATE INDEX idx_executions_executed_at ON executions (executed_at);
CREATE INDEX idx_executions_owner_executed_at ON executions (owner_id, executed_at);
CREATE INDEX idx_executions_monitor_executed_at ON executions (monitor_id, executed_at);
CREATE INDEX idx_executions_request_id ON executions (request_id);
CREATE INDEX idx_executions_workspace_id ON executions (workspace_id);
