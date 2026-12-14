package com.reqnox.analytics.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "HTTP status code count entry for Recharts")
public record StatusCodeCountDto(
    String statusCode,
    String category,
    long count,
    double percentage
) {
}
