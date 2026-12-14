package com.reqnox.exception;

import org.springframework.http.HttpStatus;

public class BadRequestException extends ReqnoxException {
    public BadRequestException(String errorCode, String message) {
        super(HttpStatus.BAD_REQUEST, errorCode, message);
    }
}
