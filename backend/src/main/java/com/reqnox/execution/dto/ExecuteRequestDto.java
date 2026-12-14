package com.reqnox.execution.dto;

import com.reqnox.request.dto.AssertionDto;
import com.reqnox.request.dto.KeyValueDto;
import com.reqnox.request.dto.RequestAuthConfigDto;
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

@Schema(description = "Ad-hoc HTTP request execution payload")
public record ExecuteRequestDto(
    UUID workspaceId,
    UUID environmentId,

    @Size(max = 180)
    String requestName,

    @NotNull(message = "HTTP method is required")
    HttpMethodType method,

    @NotBlank(message = "URL is required")
    @Size(max = 2048)
    String url,

    BodyType bodyType,
    String rawBody,

    @Valid
    List<MultipartPartDto> multipartParts,

    AuthType authType,
    RequestAuthConfigDto authConfig,

    @Min(500)
    @Max(30000)
    Integer timeoutMs,

    Boolean followRedirects,
    Boolean captureResponseBody,

    @Valid
    List<KeyValueDto> headers,

    @Valid
    List<KeyValueDto> parameters,

    @Valid
    List<AssertionDto> assertions
) {
    @Schema(description = "Multipart form part")
    public record MultipartPartDto(
        @NotBlank String name,
        String value,
        String filename,
        String contentType
    ) {
    }
}
