package com.reqnox.exception;

import org.springframework.http.HttpStatus;

public class InvalidTokenException extends ReqnoxException {
    public InvalidTokenException(String message) {
        super(HttpStatus.UNAUTHORIZED, "INVALID_TOKEN", message);
    }
}
