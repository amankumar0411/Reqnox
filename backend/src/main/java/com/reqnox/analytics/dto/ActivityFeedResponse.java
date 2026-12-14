package com.reqnox.analytics.dto;

import com.reqnox.execution.dto.ExecutionHistoryDto;
import com.reqnox.incident.dto.IncidentResponse;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "Recent executions and incident activity feed")
public record ActivityFeedResponse(
    List<ExecutionHistoryDto> recentExecutions,
    List<IncidentResponse> recentIncidents
) {
}
