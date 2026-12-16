package com.reqnox.request.service;

import com.reqnox.collection.entity.ApiCollection;
import com.reqnox.collection.entity.CollectionFolder;
import com.reqnox.collection.repository.ApiCollectionRepository;
import com.reqnox.collection.repository.CollectionFolderRepository;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.exception.BadRequestException;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.request.dto.ApiRequestResponse;
import com.reqnox.request.dto.AssertionDto;
import com.reqnox.request.dto.KeyValueDto;
import com.reqnox.request.dto.RequestAuthConfigDto;
import com.reqnox.request.dto.SaveApiRequestDto;
import com.reqnox.request.dto.UpdateApiRequestDto;
import com.reqnox.request.entity.ApiRequest;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.RequestAssertion;
import com.reqnox.request.entity.RequestHeader;
import com.reqnox.request.entity.RequestParameter;
import com.reqnox.request.repository.ApiRequestRepository;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.util.AppUtils;
import com.reqnox.util.CryptoService;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;

/**
 * Manages saved API requests, headers, query parameters, assertions, and collection/folder placement.
 */
@Service
@RequiredArgsConstructor
public class ApiRequestService {

    private final ApiRequestRepository apiRequestRepository;
    private final ApiCollectionRepository collectionRepository;
    private final CollectionFolderRepository folderRepository;
    private final WorkspaceService workspaceService;
    private final UserService userService;
    private final CryptoService cryptoService;
    private final JsonMapper jsonMapper;

    @Transactional
    public ApiRequestResponse createRequest(UUID userId, SaveApiRequestDto dto) {
        User owner = userService.findEntityById(userId);
        Workspace workspace = workspaceService.resolveWorkspaceOrPersonal(dto.workspaceId(), userId);

        ApiCollection collection = dto.collectionId() != null
            ? requireOwnedCollection(dto.collectionId(), userId, "Collection not found")
            : null;
        if (collection != null) {
            workspace = collection.getWorkspace();
        }

        CollectionFolder folder = resolveFolder(dto.folderId(), collection);

        ApiRequest entity = ApiRequest.builder()
            .workspace(workspace)
            .collection(collection)
            .folder(folder)
            .owner(owner)
            .name(dto.name().trim())
            .description(dto.description() != null ? dto.description().trim() : null)
            .method(dto.method())
            .url(dto.url().trim())
            .bodyType(dto.bodyType() != null ? dto.bodyType() : BodyType.NONE)
            .rawBody(dto.rawBody())
            .authType(dto.authType() != null ? dto.authType() : AuthType.NONE)
            .authConfigEncrypted(encryptAuthConfig(dto.authType(), dto.authConfig()))
            .timeoutMs(dto.timeoutMs() != null ? dto.timeoutMs() : 10000)
            .followRedirects(dto.followRedirects() == null || dto.followRedirects())
            .build();

        applyHeaders(entity, dto.headers());
        applyParameters(entity, dto.parameters());
        applyAssertions(entity, dto.assertions());

        ApiRequest saved = apiRequestRepository.save(entity);
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ApiRequestResponse> listRequests(
        UUID userId,
        UUID workspaceId,
        UUID collectionId,
        UUID folderId,
        String search,
        Pageable pageable
    ) {
        workspaceService.verifyOptionalOwnedWorkspace(workspaceId, userId);
        String normalizedSearch = AppUtils.trimToNull(search);
        Page<ApiRequestResponse> page = apiRequestRepository
            .searchRequests(userId, workspaceId, collectionId, folderId, normalizedSearch, pageable)
            .map(this::toResponse);
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public ApiRequestResponse getRequest(UUID requestId, UUID userId) {
        return toResponse(requireOwnedRequest(requestId, userId));
    }

    @Transactional
    public ApiRequestResponse updateRequest(UUID requestId, UUID userId, UpdateApiRequestDto dto) {
        ApiRequest entity = requireOwnedRequest(requestId, userId);

        if (Boolean.TRUE.equals(dto.detachFromCollection())) {
            entity.setCollection(null);
            entity.setFolder(null);
        } else if (dto.collectionId() != null) {
            ApiCollection targetCollection = requireOwnedCollection(dto.collectionId(), userId, "Target collection not found");
            entity.setCollection(targetCollection);
            entity.setWorkspace(targetCollection.getWorkspace());
            entity.setFolder(resolveFolder(dto.folderId(), targetCollection));
        } else if (dto.folderId() != null) {
            entity.setFolder(resolveFolder(dto.folderId(), entity.getCollection()));
        }

        AppUtils.applyIfNotBlank(dto.name(), entity::setName);
        if (dto.description() != null) {
            entity.setDescription(dto.description().trim());
        }
        AppUtils.applyIfNotNull(dto.method(), entity::setMethod);
        AppUtils.applyIfNotBlank(dto.url(), entity::setUrl);
        AppUtils.applyIfNotNull(dto.bodyType(), entity::setBodyType);
        AppUtils.applyIfNotNull(dto.rawBody(), entity::setRawBody);
        if (dto.authType() != null) {
            entity.setAuthType(dto.authType());
            if (dto.authType() == AuthType.NONE) {
                entity.setAuthConfigEncrypted(null);
            }
        }
        if (dto.authConfig() != null) {
            entity.setAuthConfigEncrypted(encryptAuthConfig(entity.getAuthType(), dto.authConfig()));
        }
        AppUtils.applyIfNotNull(dto.timeoutMs(), entity::setTimeoutMs);
        AppUtils.applyIfNotNull(dto.followRedirects(), entity::setFollowRedirects);
        if (dto.headers() != null) {
            entity.getHeaders().clear();
            applyHeaders(entity, dto.headers());
        }
        if (dto.parameters() != null) {
            entity.getParameters().clear();
            applyParameters(entity, dto.parameters());
        }
        if (dto.assertions() != null) {
            entity.getAssertions().clear();
            applyAssertions(entity, dto.assertions());
        }

        return toResponse(apiRequestRepository.save(entity));
    }

    @Transactional
    public void deleteRequest(UUID requestId, UUID userId) {
        ApiRequest entity = requireOwnedRequest(requestId, userId);
        apiRequestRepository.delete(entity);
    }

    @Transactional(readOnly = true)
    public ApiRequest requireOwnedRequest(UUID requestId, UUID userId) {
        return apiRequestRepository.findByIdAndOwnerId(requestId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("API request not found"));
    }

    public ApiRequestResponse toResponse(ApiRequest entity) {
        RequestAuthConfigDto decrypted = decryptAuthConfig(entity);
        return ApiRequestResponse.from(entity, decrypted != null ? decrypted.masked() : null);
    }

    public RequestAuthConfigDto decryptAuthConfig(ApiRequest entity) {
        if (entity.getAuthConfigEncrypted() == null || entity.getAuthConfigEncrypted().isBlank()) {
            return null;
        }
        String json = cryptoService.decrypt(entity.getAuthConfigEncrypted());
        return jsonMapper.readValue(json, RequestAuthConfigDto.class);
    }

    public RequestAuthConfigDto decryptAuthConfigOrNull(String encrypted) {
        if (encrypted == null || encrypted.isBlank()) {
            return null;
        }
        try {
            return jsonMapper.readValue(cryptoService.decrypt(encrypted), RequestAuthConfigDto.class);
        } catch (Exception ex) {
            return null;
        }
    }

    public String encryptAuthConfig(AuthType authType, RequestAuthConfigDto config) {
        if (config == null || authType == null || authType == AuthType.NONE) {
            return null;
        }
        String json = jsonMapper.writeValueAsString(config);
        return cryptoService.encrypt(json);
    }

    private ApiCollection requireOwnedCollection(UUID collectionId, UUID userId, String message) {
        return collectionRepository.findByIdAndOwnerId(collectionId, userId)
            .orElseThrow(() -> new ResourceNotFoundException(message));
    }

    private CollectionFolder resolveFolder(UUID folderId, ApiCollection collection) {
        if (folderId == null) {
            return null;
        }
        if (collection == null) {
            throw new BadRequestException("COLLECTION_REQUIRED", "collectionId is required when assigning a folderId");
        }
        return folderRepository.findByIdAndCollectionId(folderId, collection.getId())
            .orElseThrow(() -> new ResourceNotFoundException("Collection folder not found in specified collection"));
    }

    private void applyHeaders(ApiRequest entity, List<KeyValueDto> headers) {
        if (headers == null) {
            return;
        }
        for (int i = 0; i < headers.size(); i++) {
            KeyValueDto dto = headers.get(i);
            entity.getHeaders().add(RequestHeader.builder()
                .request(entity)
                .headerKey(dto.key().trim())
                .headerValue(dto.value() != null ? dto.value() : "")
                .enabled(dto.enabled() == null || dto.enabled())
                .sortOrder(i)
                .build());
        }
    }

    private void applyParameters(ApiRequest entity, List<KeyValueDto> params) {
        if (params == null) {
            return;
        }
        for (int i = 0; i < params.size(); i++) {
            KeyValueDto dto = params.get(i);
            entity.getParameters().add(RequestParameter.builder()
                .request(entity)
                .paramKey(dto.key().trim())
                .paramValue(dto.value() != null ? dto.value() : "")
                .enabled(dto.enabled() == null || dto.enabled())
                .sortOrder(i)
                .build());
        }
    }

    private void applyAssertions(ApiRequest entity, List<AssertionDto> assertions) {
        if (assertions == null) {
            return;
        }
        for (AssertionDto dto : assertions) {
            entity.getAssertions().add(RequestAssertion.builder()
                .request(entity)
                .assertionType(dto.assertionType())
                .target(dto.target())
                .expectedValue(dto.expectedValue())
                .enabled(dto.enabled() == null || dto.enabled())
                .build());
        }
    }
}
