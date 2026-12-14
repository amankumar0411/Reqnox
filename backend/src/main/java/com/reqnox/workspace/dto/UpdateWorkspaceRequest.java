package com.reqnox.workspace.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

@Schema(description = "Update workspace request")
public record UpdateWorkspaceRequest(
    @Size(min = 2, max = 100, message = "Workspace name must be between 2 and 100 characters")
    String name,

    @Size(max = 500, message = "Description must not exceed 500 characters")
    String description
) {
}
