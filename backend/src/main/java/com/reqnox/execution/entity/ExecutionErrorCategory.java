package com.reqnox.execution.entity;

public enum ExecutionErrorCategory {
    NONE,
    TIMEOUT,
    DNS_ERROR,
    CONNECTION_REFUSED,
    TLS_ERROR,
    SSRF_BLOCKED,
    ASSERTION_FAILED,
    HTTP_ERROR,
    RESPONSE_TOO_LARGE,
    UNKNOWN
}
