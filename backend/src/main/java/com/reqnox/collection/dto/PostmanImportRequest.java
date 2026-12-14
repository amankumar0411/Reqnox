package com.reqnox.collection.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.JsonNode;

import java.util.UUID;

@Schema(description = "Postman Collection v2.1 JSON import payload")
public record PostmanImportRequest(
    UUID workspaceId,

    @NotNull(message = "Postman collection JSON is required")
    JsonNode collectionJson
) {
}
