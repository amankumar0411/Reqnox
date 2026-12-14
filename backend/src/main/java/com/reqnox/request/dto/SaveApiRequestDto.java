package com.reqnox.request.dto;

import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

@Schema(description = "Create or save API request payload")
public record SaveApiRequestDto(
    UUID workspaceId,
    UUID collectionId,
    UUID folderId,

    @NotBlank(message = "Request name is required")
    @Size(min = 1, max = 180)
    String name,

    @Size(max = 1000)
    String description,

    @NotNull(message = "HTTP method is required")
    HttpMethodType method,

    @NotBlank(message = "URL is required")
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
