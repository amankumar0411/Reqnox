package com.reqnox.request.entity;

public enum AssertionType {
    STATUS_CODE,
    RESPONSE_TIME_MAX_MS,
    HEADER_EXISTS,
    HEADER_EQUALS,
    JSON_PATH_EQUALS,
    BODY_CONTAINS
}
