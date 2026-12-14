package com.reqnox.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

@Schema(description = "Account deletion confirmation payload")
public record DeleteAccountRequest(
    @NotBlank(message = "Password confirmation is required")
    String password
) {
}
