package com.reqnox.collection.dto;

import com.reqnox.request.dto.ApiRequestResponse;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(description = "Full collection tree including nested folders and requests")
public record CollectionDetailResponse(
    UUID id,
    UUID workspaceId,
    String name,
    String description,
    List<CollectionFolderTreeDto> folders,
    List<ApiRequestResponse> requests,
    Instant createdAt,
    Instant updatedAt
) {
}
