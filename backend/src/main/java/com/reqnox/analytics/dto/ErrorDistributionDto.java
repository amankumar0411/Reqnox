package com.reqnox.analytics.dto;

import com.reqnox.execution.entity.ExecutionErrorCategory;
import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Categorized error count")
public record ErrorDistributionDto(
    ExecutionErrorCategory errorCategory,
    long count,
    double percentage
) {
}
