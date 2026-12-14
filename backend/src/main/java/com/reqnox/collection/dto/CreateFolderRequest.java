package com.reqnox.collection.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

@Schema(description = "Create folder inside a collection")
public record CreateFolderRequest(
    UUID parentFolderId,

    @NotBlank(message = "Folder name is required")
    @Size(min = 1, max = 150)
    String name
) {
}
