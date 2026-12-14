package com.reqnox.exception;

import org.springframework.http.HttpStatus;

public class AccountDisabledException extends ReqnoxException {
    public AccountDisabledException(String message) {
        super(HttpStatus.FORBIDDEN, "ACCOUNT_DISABLED", message);
    }
}
