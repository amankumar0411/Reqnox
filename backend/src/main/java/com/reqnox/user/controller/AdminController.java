package com.reqnox.user.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.incident.entity.IncidentStatus;
import com.reqnox.incident.repository.IncidentRepository;
import com.reqnox.monitor.repository.MonitorRepository;
import com.reqnox.user.repository.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Admin", description = "Platform-wide administrative overview endpoints")
public class AdminController {

    private final UserRepository userRepository;
    private final MonitorRepository monitorRepository;
    private final ExecutionRepository executionRepository;
    private final IncidentRepository incidentRepository;

    @GetMapping("/overview")
    @Operation(summary = "Get platform-wide counts (ADMIN role required)")
    public ResponseEntity<ApiResponse<Map<String, Long>>> getPlatformOverview() {
        long openIncidents = incidentRepository.findAll().stream()
            .filter(i -> i.getStatus() != IncidentStatus.RESOLVED)
            .count();
        return ResponseEntity.ok(ApiResponse.ok(Map.of(
            "totalUsers", userRepository.count(),
            "totalMonitors", monitorRepository.count(),
            "totalExecutions", executionRepository.count(),
            "activeIncidents", openIncidents
        )));
    }
}
