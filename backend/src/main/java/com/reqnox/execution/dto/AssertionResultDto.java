package com.reqnox.execution.dto;

import com.reqnox.request.entity.AssertionType;
import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Result of evaluating a single declarative assertion")
public record AssertionResultDto(
    AssertionType assertionType,
    String target,
    String expectedValue,
    String actualValue,
    boolean passed,
    String message
) {
}
