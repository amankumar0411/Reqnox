package com.reqnox.incident.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.incident.dto.IncidentResponse;
import com.reqnox.incident.entity.IncidentStatus;
import com.reqnox.incident.service.IncidentService;
import com.reqnox.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/incidents")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Incidents", description = "Automated and manual incident lifecycle management")
public class IncidentController {

    private final IncidentService incidentService;

    @GetMapping
    @Operation(summary = "List incidents")
    public ResponseEntity<ApiResponse<PagedResponse<IncidentResponse>>> listIncidents(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(required = false) UUID monitorId,
        @RequestParam(required = false) IncidentStatus status,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            incidentService.listIncidents(userId, workspaceId, monitorId, status, pageable)
        ));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get incident details")
    public ResponseEntity<ApiResponse<IncidentResponse>> getIncident(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(incidentService.getIncident(id, userId)));
    }

    @PostMapping("/{id}/acknowledge")
    @Operation(summary = "Acknowledge an open incident")
    public ResponseEntity<ApiResponse<IncidentResponse>> acknowledgeIncident(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            "Incident acknowledged",
            incidentService.acknowledgeIncident(id, userId)
        ));
    }

    @PostMapping("/{id}/resolve")
    @Operation(summary = "Manually resolve an incident")
    public ResponseEntity<ApiResponse<IncidentResponse>> resolveIncident(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            "Incident resolved",
            incidentService.resolveIncident(id, userId)
        ));
    }
}
