package com.reqnox.request.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "HTTP header entry")
public record KeyValueDto(
    @NotBlank(message = "Key is required")
    @Size(max = 255)
    String key,

    @Size(max = 2048)
    String value,

    Boolean enabled
) {
}
