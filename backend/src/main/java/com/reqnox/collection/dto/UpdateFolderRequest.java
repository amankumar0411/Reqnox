package com.reqnox.collection.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Rename collection folder")
public record UpdateFolderRequest(
    @NotBlank(message = "Folder name is required")
    @Size(min = 1, max = 150)
    String name
) {
}
