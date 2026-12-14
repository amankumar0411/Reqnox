package com.reqnox.exception;

import org.springframework.http.HttpStatus;

public class SsrfBlockedException extends ReqnoxException {
    public SsrfBlockedException(String message) {
        super(HttpStatus.BAD_REQUEST, "SSRF_BLOCKED", message);
    }
}
