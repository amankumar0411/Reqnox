package com.reqnox.auth.dto;

import com.reqnox.auth.entity.ClientType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

@Schema(description = "User login payload")
public record LoginRequest(
    @NotBlank(message = "Email is required")
    @Email(message = "Email must be a valid email address")
    @Schema(example = "aman@reqnox.io")
    String email,

    @NotBlank(message = "Password is required")
    @Schema(example = "StrongPass!2026")
    String password,

    @Schema(description = "Optional client mode (WEB uses HttpOnly cookie; EXTENSION returns token in body)", example = "EXTENSION")
    ClientType clientType
) {
}
