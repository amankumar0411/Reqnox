CREATE TABLE workspaces (
    id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(500) NULL,
    is_personal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_workspaces PRIMARY KEY (id),
    CONSTRAINT fk_workspaces_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE collections (
    id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description VARCHAR(1000) NULL,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_collections PRIMARY KEY (id),
    CONSTRAINT fk_collections_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_collections_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE collection_folders (
    id VARCHAR(36) NOT NULL,
    collection_id VARCHAR(36) NOT NULL,
    parent_folder_id VARCHAR(36) NULL,
    name VARCHAR(150) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_collection_folders PRIMARY KEY (id),
    CONSTRAINT fk_collection_folders_collection FOREIGN KEY (collection_id) REFERENCES collections (id) ON DELETE CASCADE,
    CONSTRAINT fk_collection_folders_parent FOREIGN KEY (parent_folder_id) REFERENCES collection_folders (id) ON DELETE CASCADE
);

CREATE TABLE api_requests (
    id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    collection_id VARCHAR(36) NULL,
    folder_id VARCHAR(36) NULL,
    owner_id VARCHAR(36) NOT NULL,
    name VARCHAR(180) NOT NULL,
    description VARCHAR(1000) NULL,
    method VARCHAR(10) NOT NULL,
    url VARCHAR(2048) NOT NULL,
    body_type VARCHAR(30) NOT NULL,
    raw_body TEXT NULL,
    auth_type VARCHAR(30) NOT NULL,
    auth_config_encrypted TEXT NULL,
    timeout_ms INT NOT NULL DEFAULT 10000,
    follow_redirects BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_api_requests PRIMARY KEY (id),
    CONSTRAINT fk_api_requests_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_api_requests_collection FOREIGN KEY (collection_id) REFERENCES collections (id) ON DELETE CASCADE,
    CONSTRAINT fk_api_requests_folder FOREIGN KEY (folder_id) REFERENCES collection_folders (id) ON DELETE SET NULL,
    CONSTRAINT fk_api_requests_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE request_headers (
    id VARCHAR(36) NOT NULL,
    request_id VARCHAR(36) NOT NULL,
    header_key VARCHAR(255) NOT NULL,
    header_value VARCHAR(2048) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    CONSTRAINT pk_request_headers PRIMARY KEY (id),
    CONSTRAINT fk_request_headers_request FOREIGN KEY (request_id) REFERENCES api_requests (id) ON DELETE CASCADE
);

CREATE TABLE request_parameters (
    id VARCHAR(36) NOT NULL,
    request_id VARCHAR(36) NOT NULL,
    param_key VARCHAR(255) NOT NULL,
    param_value VARCHAR(2048) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    CONSTRAINT pk_request_parameters PRIMARY KEY (id),
    CONSTRAINT fk_request_parameters_request FOREIGN KEY (request_id) REFERENCES api_requests (id) ON DELETE CASCADE
);

CREATE TABLE request_assertions (
    id VARCHAR(36) NOT NULL,
    request_id VARCHAR(36) NOT NULL,
    assertion_type VARCHAR(40) NOT NULL,
    target VARCHAR(255) NULL,
    expected_value VARCHAR(1024) NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT pk_request_assertions PRIMARY KEY (id),
    CONSTRAINT fk_request_assertions_request FOREIGN KEY (request_id) REFERENCES api_requests (id) ON DELETE CASCADE
);

CREATE TABLE environments (
    id VARCHAR(36) NOT NULL,
    workspace_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    name VARCHAR(120) NOT NULL,
    env_type VARCHAR(20) NOT NULL,
    description VARCHAR(500) NULL,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_environments PRIMARY KEY (id),
    CONSTRAINT fk_environments_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_environments_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE environment_variables (
    id VARCHAR(36) NOT NULL,
    environment_id VARCHAR(36) NOT NULL,
    var_key VARCHAR(150) NOT NULL,
    var_value TEXT NULL,
    encrypted_value TEXT NULL,
    is_secret BOOLEAN NOT NULL DEFAULT FALSE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_environment_variables PRIMARY KEY (id),
    CONSTRAINT uk_env_var_key UNIQUE (environment_id, var_key),
    CONSTRAINT fk_env_vars_environment FOREIGN KEY (environment_id) REFERENCES environments (id) ON DELETE CASCADE
);

CREATE INDEX idx_workspaces_owner_id ON workspaces (owner_id);
CREATE INDEX idx_collections_workspace_id ON collections (workspace_id);
CREATE INDEX idx_collections_owner_id ON collections (owner_id);
CREATE INDEX idx_collection_folders_collection_id ON collection_folders (collection_id);
CREATE INDEX idx_api_requests_workspace_id ON api_requests (workspace_id);
CREATE INDEX idx_api_requests_collection_id ON api_requests (collection_id);
CREATE INDEX idx_api_requests_owner_id ON api_requests (owner_id);
CREATE INDEX idx_environments_workspace_id ON environments (workspace_id);
CREATE INDEX idx_environments_owner_id ON environments (owner_id);
