package com.reqnox.workspace.dto;

import com.reqnox.workspace.entity.Workspace;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "Workspace summary")
public record WorkspaceResponse(
    UUID id,
    UUID ownerId,
    String name,
    String description,
    boolean personal,
    Instant createdAt,
    Instant updatedAt
) {
    public static WorkspaceResponse from(Workspace workspace) {
        return new WorkspaceResponse(
            workspace.getId(),
            workspace.getOwner().getId(),
            workspace.getName(),
            workspace.getDescription(),
            workspace.isPersonal(),
            workspace.getCreatedAt(),
            workspace.getUpdatedAt()
        );
    }
}
