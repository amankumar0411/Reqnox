package com.reqnox.auth.dto;

import com.reqnox.auth.entity.ClientType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "User registration payload")
public record RegisterRequest(
    @NotBlank(message = "Full name is required")
    @Size(min = 2, max = 120, message = "Full name must be between 2 and 120 characters")
    @Schema(example = "Aman Sharma")
    String fullName,

    @NotBlank(message = "Email is required")
    @Email(message = "Email must be a valid email address")
    @Size(max = 255, message = "Email must not exceed 255 characters")
    @Schema(example = "aman@reqnox.io")
    String email,

    @NotBlank(message = "Password is required")
    @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters")
    @Schema(example = "StrongPass!2026")
    String password,

    @Schema(description = "Optional client mode (WEB uses HttpOnly cookie; EXTENSION returns token in body)", example = "EXTENSION")
    ClientType clientType
) {
}
