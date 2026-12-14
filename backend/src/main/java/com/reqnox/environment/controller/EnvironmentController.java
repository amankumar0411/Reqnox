package com.reqnox.environment.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.environment.dto.CreateEnvironmentRequest;
import com.reqnox.environment.dto.EnvironmentResponse;
import com.reqnox.environment.dto.EnvironmentVariableResponse;
import com.reqnox.environment.dto.UpdateEnvironmentRequest;
import com.reqnox.environment.dto.UpdateVariableRequest;
import com.reqnox.environment.dto.VariableInputRequest;
import com.reqnox.environment.service.EnvironmentService;
import com.reqnox.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/environments")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Environments", description = "Environment management and AES-GCM encrypted secret variables")
public class EnvironmentController {

    private final EnvironmentService environmentService;

    @GetMapping
    @Operation(summary = "List environments (optionally filtered by workspace)")
    public ResponseEntity<ApiResponse<List<EnvironmentResponse>>> listEnvironments(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(environmentService.listEnvironments(userId, workspaceId)));
    }

    @PostMapping
    @Operation(summary = "Create environment")
    public ResponseEntity<ApiResponse<EnvironmentResponse>> createEnvironment(
        Authentication authentication,
        @Valid @RequestBody CreateEnvironmentRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Environment created successfully", environmentService.createEnvironment(userId, request)));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get environment details (secret values are masked)")
    public ResponseEntity<ApiResponse<EnvironmentResponse>> getEnvironment(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(environmentService.getEnvironment(id, userId)));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update environment metadata")
    public ResponseEntity<ApiResponse<EnvironmentResponse>> updateEnvironment(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody UpdateEnvironmentRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(
            ApiResponse.ok("Environment updated successfully", environmentService.updateEnvironment(id, userId, request))
        );
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete environment")
    public ResponseEntity<ApiResponse<Void>> deleteEnvironment(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        environmentService.deleteEnvironment(id, userId);
        return ResponseEntity.ok(ApiResponse.message("Environment deleted successfully"));
    }

    @PostMapping("/{id}/duplicate")
    @Operation(summary = "Duplicate environment including encrypted secrets")
    public ResponseEntity<ApiResponse<EnvironmentResponse>> duplicateEnvironment(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Environment duplicated successfully", environmentService.duplicateEnvironment(id, userId)));
    }

    @PostMapping("/{id}/variables")
    @Operation(summary = "Add variable to environment")
    public ResponseEntity<ApiResponse<EnvironmentVariableResponse>> addVariable(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody VariableInputRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Variable added successfully", environmentService.addVariable(id, userId, request)));
    }

    @PatchMapping("/{id}/variables/{variableId}")
    @Operation(summary = "Update environment variable")
    public ResponseEntity<ApiResponse<EnvironmentVariableResponse>> updateVariable(
        Authentication authentication,
        @PathVariable UUID id,
        @PathVariable UUID variableId,
        @Valid @RequestBody UpdateVariableRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(
            ApiResponse.ok("Variable updated successfully", environmentService.updateVariable(id, variableId, userId, request))
        );
    }

    @DeleteMapping("/{id}/variables/{variableId}")
    @Operation(summary = "Delete environment variable")
    public ResponseEntity<ApiResponse<Void>> deleteVariable(
        Authentication authentication,
        @PathVariable UUID id,
        @PathVariable UUID variableId
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        environmentService.deleteVariable(id, variableId, userId);
        return ResponseEntity.ok(ApiResponse.message("Variable deleted successfully"));
    }
}
