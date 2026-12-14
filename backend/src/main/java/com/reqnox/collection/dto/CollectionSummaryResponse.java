package com.reqnox.collection.dto;

import com.reqnox.collection.entity.ApiCollection;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "Collection summary")
public record CollectionSummaryResponse(
    UUID id,
    UUID workspaceId,
    String name,
    String description,
    Instant createdAt,
    Instant updatedAt
) {
    public static CollectionSummaryResponse from(ApiCollection collection) {
        return new CollectionSummaryResponse(
            collection.getId(),
            collection.getWorkspace().getId(),
            collection.getName(),
            collection.getDescription(),
            collection.getCreatedAt(),
            collection.getUpdatedAt()
        );
    }
}
