package com.reqnox.request.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;

@JsonInclude(JsonInclude.Include.NON_NULL)
@Schema(description = "Request authentication configuration")
public record RequestAuthConfigDto(
    String username,
    String password,
    String token,
    String keyName,
    String keyValue,
    String addTo,
    String headerName,
    String headerValue
) {
    private static final String MASK = "••••••••";

    public RequestAuthConfigDto masked() {
        return new RequestAuthConfigDto(
            username,
            password != null && !password.isBlank() ? MASK : null,
            token != null && !token.isBlank() ? MASK : null,
            keyName,
            keyValue != null && !keyValue.isBlank() ? MASK : null,
            addTo,
            headerName,
            headerValue != null && !headerValue.isBlank() ? MASK : null
        );
    }
}
