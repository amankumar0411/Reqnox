package com.reqnox.request.dto;

import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

@Schema(description = "Update saved API request payload (supports moving across collections/folders)")
public record UpdateApiRequestDto(
    UUID collectionId,
    UUID folderId,
    Boolean detachFromCollection,

    @Size(min = 1, max = 180)
    String name,

    @Size(max = 1000)
    String description,

    HttpMethodType method,

    @Size(max = 2048)
    String url,

    BodyType bodyType,
    String rawBody,
    AuthType authType,
    RequestAuthConfigDto authConfig,

    @Min(500)
    @Max(30000)
    Integer timeoutMs,

    Boolean followRedirects,

    @Valid
    List<KeyValueDto> headers,

    @Valid
    List<KeyValueDto> parameters,

    @Valid
    List<AssertionDto> assertions
) {
}
