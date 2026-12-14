package com.reqnox.collection.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

@Schema(description = "Create collection request")
public record CreateCollectionRequest(
    UUID workspaceId,

    @NotBlank(message = "Collection name is required")
    @Size(min = 1, max = 150)
    String name,

    @Size(max = 1000)
    String description
) {
}
