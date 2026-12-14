package com.reqnox.exception;

import org.springframework.http.HttpStatus;

public class DuplicateResourceException extends ReqnoxException {
    public DuplicateResourceException(String errorCode, String message) {
        super(HttpStatus.CONFLICT, errorCode, message);
    }
}
