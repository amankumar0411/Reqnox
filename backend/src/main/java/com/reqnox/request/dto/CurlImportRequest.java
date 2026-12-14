package com.reqnox.request.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

@Schema(description = "Import cURL command payload")
public record CurlImportRequest(
    @NotBlank(message = "cURL command is required")
    @Size(max = 16000)
    String curlCommand,

    UUID workspaceId,
    UUID collectionId,
    UUID folderId,

    @Size(max = 180)
    String name,

    Boolean save
) {
}
