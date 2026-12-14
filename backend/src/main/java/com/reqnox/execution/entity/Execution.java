package com.reqnox.execution.entity;

import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.user.entity.User;
import com.reqnox.workspace.entity.Workspace;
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
@Table(name = "executions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Execution {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", nullable = false, updatable = false, length = 36)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    private Workspace workspace;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "request_id", length = 36)
    private UUID requestId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "monitor_id", length = 36)
    private UUID monitorId;

    @Enumerated(EnumType.STRING)
    @Column(name = "execution_type", nullable = false, length = 20)
    private ExecutionType executionType;

    @Column(name = "request_name", length = 180)
    private String requestName;

    @Enumerated(EnumType.STRING)
    @Column(name = "method", nullable = false, length = 10)
    private HttpMethodType method;

    @Column(name = "target_url", nullable = false, length = 2048)
    private String targetUrl;

    @Column(name = "status_code")
    private Integer statusCode;

    @Column(name = "success", nullable = false)
    private boolean success;

    @Column(name = "response_time_ms", nullable = false)
    private long responseTimeMs;

    @Column(name = "response_size_bytes", nullable = false)
    private long responseSizeBytes;

    @Column(name = "content_type", length = 255)
    private String contentType;

    @Column(name = "response_headers_json", columnDefinition = "TEXT")
    private String responseHeadersJson;

    @Column(name = "response_body", columnDefinition = "TEXT")
    private String responseBody;

    @Column(name = "assertions_passed", nullable = false)
    private int assertionsPassed;

    @Column(name = "assertions_failed", nullable = false)
    private int assertionsFailed;

    @Column(name = "assertions_result_json", columnDefinition = "TEXT")
    private String assertionsResultJson;

    @Enumerated(EnumType.STRING)
    @Column(name = "error_category", length = 40)
    private ExecutionErrorCategory errorCategory;

    @Column(name = "error_message", length = 1000)
    private String errorMessage;

    @Column(name = "timed_out", nullable = false)
    private boolean timedOut;

    @Column(name = "executed_at", nullable = false)
    private Instant executedAt;

    @PrePersist
    void onCreate() {
        if (this.executedAt == null) {
            this.executedAt = Instant.now();
        }
    }
}
