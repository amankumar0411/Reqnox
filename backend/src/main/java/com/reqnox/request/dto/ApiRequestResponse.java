package com.reqnox.request.dto;

import com.reqnox.request.entity.ApiRequest;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(description = "Saved API request details")
public record ApiRequestResponse(
    UUID id,
    UUID workspaceId,
    UUID collectionId,
    UUID folderId,
    String name,
    String description,
    HttpMethodType method,
    String url,
    BodyType bodyType,
    String rawBody,
    AuthType authType,
    RequestAuthConfigDto authConfig,
    int timeoutMs,
    boolean followRedirects,
    List<KeyValueDto> headers,
    List<KeyValueDto> parameters,
    List<AssertionDto> assertions,
    Instant createdAt,
    Instant updatedAt
) {
    public static ApiRequestResponse from(ApiRequest entity, RequestAuthConfigDto maskedAuthConfig) {
        return new ApiRequestResponse(
            entity.getId(),
            entity.getWorkspace().getId(),
            entity.getCollection() != null ? entity.getCollection().getId() : null,
            entity.getFolder() != null ? entity.getFolder().getId() : null,
            entity.getName(),
            entity.getDescription(),
            entity.getMethod(),
            entity.getUrl(),
            entity.getBodyType(),
            entity.getRawBody(),
            entity.getAuthType(),
            maskedAuthConfig,
            entity.getTimeoutMs(),
            entity.isFollowRedirects(),
            entity.getHeaders().stream()
                .map(h -> new KeyValueDto(h.getHeaderKey(), h.getHeaderValue(), h.isEnabled()))
                .toList(),
            entity.getParameters().stream()
                .map(p -> new KeyValueDto(p.getParamKey(), p.getParamValue(), p.isEnabled()))
                .toList(),
            entity.getAssertions().stream()
                .map(a -> new AssertionDto(a.getAssertionType(), a.getTarget(), a.getExpectedValue(), a.isEnabled()))
                .toList(),
            entity.getCreatedAt(),
            entity.getUpdatedAt()
        );
    }
}
