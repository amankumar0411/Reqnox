package com.reqnox.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * Base domain exception carrying an HTTP status and stable machine-readable error code.
 */
@Getter
public class ReqnoxException extends RuntimeException {

    private final HttpStatus status;
    private final String errorCode;

    public ReqnoxException(HttpStatus status, String errorCode, String message) {
        super(message);
        this.status = status;
        this.errorCode = errorCode;
    }

    public ReqnoxException(HttpStatus status, String errorCode, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
        this.errorCode = errorCode;
    }
}
