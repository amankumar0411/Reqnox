package com.reqnox.workspace.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.security.SecurityUtils;
import com.reqnox.workspace.dto.CreateWorkspaceRequest;
import com.reqnox.workspace.dto.UpdateWorkspaceRequest;
import com.reqnox.workspace.dto.WorkspaceResponse;
import com.reqnox.workspace.service.WorkspaceService;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/workspaces")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Workspaces", description = "Workspace isolation and management")
public class WorkspaceController {

    private final WorkspaceService workspaceService;

    @GetMapping
    @Operation(summary = "List user workspaces")
    public ResponseEntity<ApiResponse<List<WorkspaceResponse>>> listWorkspaces(Authentication authentication) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(workspaceService.listWorkspaces(userId)));
    }

    @PostMapping
    @Operation(summary = "Create a new workspace")
    public ResponseEntity<ApiResponse<WorkspaceResponse>> createWorkspace(
        Authentication authentication,
        @Valid @RequestBody CreateWorkspaceRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Workspace created successfully", workspaceService.createWorkspace(userId, request)));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get workspace details")
    public ResponseEntity<ApiResponse<WorkspaceResponse>> getWorkspace(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(workspaceService.getWorkspace(id, userId)));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update workspace")
    public ResponseEntity<ApiResponse<WorkspaceResponse>> updateWorkspace(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody UpdateWorkspaceRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok("Workspace updated successfully", workspaceService.updateWorkspace(id, userId, request)));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete workspace")
    public ResponseEntity<ApiResponse<Void>> deleteWorkspace(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        workspaceService.deleteWorkspace(id, userId);
        return ResponseEntity.ok(ApiResponse.message("Workspace deleted successfully"));
    }
}
