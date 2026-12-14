package com.reqnox.auth.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Refresh token rotation or logout payload (optional when using HttpOnly cookie)")
public record RefreshTokenRequest(
    String refreshToken
) {
}
