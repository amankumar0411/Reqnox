package com.reqnox.collection.dto;

import com.reqnox.request.dto.ApiRequestResponse;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(description = "Collection folder node with nested subfolders and requests")
public record CollectionFolderTreeDto(
    UUID id,
    UUID parentFolderId,
    String name,
    List<CollectionFolderTreeDto> folders,
    List<ApiRequestResponse> requests,
    Instant createdAt,
    Instant updatedAt
) {
}
