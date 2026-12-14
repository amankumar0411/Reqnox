package com.reqnox.collection.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

@Schema(description = "Rename or update collection metadata")
public record UpdateCollectionRequest(
    @Size(min = 1, max = 150)
    String name,

    @Size(max = 1000)
    String description
) {
}
