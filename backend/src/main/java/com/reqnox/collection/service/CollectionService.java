package com.reqnox.collection.service;

import com.reqnox.collection.dto.CollectionDetailResponse;
import com.reqnox.collection.dto.CollectionFolderTreeDto;
import com.reqnox.collection.dto.CollectionSummaryResponse;
import com.reqnox.collection.dto.CreateCollectionRequest;
import com.reqnox.collection.dto.CreateFolderRequest;
import com.reqnox.collection.dto.PostmanImportRequest;
import com.reqnox.collection.dto.UpdateCollectionRequest;
import com.reqnox.collection.dto.UpdateFolderRequest;
import com.reqnox.collection.entity.ApiCollection;
import com.reqnox.collection.entity.CollectionFolder;
import com.reqnox.collection.repository.ApiCollectionRepository;
import com.reqnox.collection.repository.CollectionFolderRepository;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.exception.BadRequestException;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.request.dto.ApiRequestResponse;
import com.reqnox.request.dto.RequestAuthConfigDto;
import com.reqnox.request.entity.ApiRequest;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.request.entity.RequestAssertion;
import com.reqnox.request.entity.RequestHeader;
import com.reqnox.request.entity.RequestParameter;
import com.reqnox.request.repository.ApiRequestRepository;
import com.reqnox.request.service.ApiRequestService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Manages Postman-style API collections, nested folders, deep duplication, and v2.1 import/export.
 */
@Service
@RequiredArgsConstructor
public class CollectionService {

    private final ApiCollectionRepository collectionRepository;
    private final CollectionFolderRepository folderRepository;
    private final ApiRequestRepository apiRequestRepository;
    private final ApiRequestService apiRequestService;
    private final WorkspaceService workspaceService;
    private final UserService userService;

    @Transactional(readOnly = true)
    public PagedResponse<CollectionSummaryResponse> listCollections(
        UUID userId,
        UUID workspaceId,
        String search,
        Pageable pageable
    ) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        String normalizedSearch = (search == null || search.isBlank()) ? null : search.trim();
        Page<CollectionSummaryResponse> page = collectionRepository
            .searchCollections(userId, workspaceId, normalizedSearch, pageable)
            .map(CollectionSummaryResponse::from);
        return PagedResponse.from(page);
    }

    @Transactional
    public CollectionSummaryResponse createCollection(UUID userId, CreateCollectionRequest request) {
        User owner = userService.findEntityById(userId);
        Workspace workspace = workspaceService.resolveWorkspaceOrPersonal(request.workspaceId(), userId);

        ApiCollection collection = ApiCollection.builder()
            .workspace(workspace)
            .owner(owner)
            .name(request.name().trim())
            .description(request.description() != null ? request.description().trim() : null)
            .build();
        return CollectionSummaryResponse.from(collectionRepository.save(collection));
    }

    @Transactional(readOnly = true)
    public CollectionDetailResponse getCollectionDetail(UUID collectionId, UUID userId) {
        ApiCollection collection = requireOwnedCollection(collectionId, userId);
        List<CollectionFolder> allFolders = folderRepository.findAllByCollectionIdOrderBySortOrderAscCreatedAtAsc(collectionId);
        List<ApiRequest> allRequests = apiRequestRepository
            .findAllByCollectionIdAndOwnerIdOrderBySortOrderAscCreatedAtAsc(collectionId, userId);

        Map<UUID, List<CollectionFolder>> childrenByParent = new HashMap<>();
        for (CollectionFolder folder : allFolders) {
            UUID parentId = folder.getParentFolder() != null ? folder.getParentFolder().getId() : null;
            childrenByParent.computeIfAbsent(parentId, k -> new ArrayList<>()).add(folder);
        }

        Map<UUID, List<ApiRequestResponse>> requestsByFolder = new HashMap<>();
        List<ApiRequestResponse> rootRequests = new ArrayList<>();
        for (ApiRequest req : allRequests) {
            ApiRequestResponse dto = apiRequestService.toResponse(req);
            if (req.getFolder() == null) {
                rootRequests.add(dto);
            } else {
                requestsByFolder.computeIfAbsent(req.getFolder().getId(), k -> new ArrayList<>()).add(dto);
            }
        }

        List<CollectionFolderTreeDto> rootFolders = buildFolderTree(null, childrenByParent, requestsByFolder);
        return new CollectionDetailResponse(
            collection.getId(),
            collection.getWorkspace().getId(),
            collection.getName(),
            collection.getDescription(),
            rootFolders,
            rootRequests,
            collection.getCreatedAt(),
            collection.getUpdatedAt()
        );
    }

    @Transactional
    public CollectionSummaryResponse updateCollection(UUID collectionId, UUID userId, UpdateCollectionRequest request) {
        ApiCollection collection = requireOwnedCollection(collectionId, userId);
        if (request.name() != null && !request.name().isBlank()) {
            collection.setName(request.name().trim());
        }
        if (request.description() != null) {
            collection.setDescription(request.description().trim());
        }
        return CollectionSummaryResponse.from(collectionRepository.save(collection));
    }

    @Transactional
    public void deleteCollection(UUID collectionId, UUID userId) {
        ApiCollection collection = requireOwnedCollection(collectionId, userId);
        collectionRepository.delete(collection);
    }

    @Transactional
    public CollectionSummaryResponse duplicateCollection(UUID collectionId, UUID userId) {
        ApiCollection source = requireOwnedCollection(collectionId, userId);
        ApiCollection copy = collectionRepository.save(ApiCollection.builder()
            .workspace(source.getWorkspace())
            .owner(source.getOwner())
            .name(source.getName() + " (Copy)")
            .description(source.getDescription())
            .build());

        List<CollectionFolder> sourceFolders = folderRepository.findAllByCollectionIdOrderBySortOrderAscCreatedAtAsc(collectionId);
        Map<UUID, List<CollectionFolder>> foldersByParent = new HashMap<>();
        for (CollectionFolder f : sourceFolders) {
            UUID parentId = f.getParentFolder() != null ? f.getParentFolder().getId() : null;
            foldersByParent.computeIfAbsent(parentId, k -> new ArrayList<>()).add(f);
        }

        Map<UUID, CollectionFolder> oldToNewFolder = new HashMap<>();
        copyFoldersRecursively(null, null, copy, foldersByParent, oldToNewFolder);

        List<ApiRequest> sourceRequests = apiRequestRepository
            .findAllByCollectionIdAndOwnerIdOrderBySortOrderAscCreatedAtAsc(collectionId, userId);
        for (ApiRequest srcReq : sourceRequests) {
            CollectionFolder targetFolder = srcReq.getFolder() != null
                ? oldToNewFolder.get(srcReq.getFolder().getId())
                : null;
            apiRequestRepository.save(copyRequestEntity(srcReq, copy, targetFolder));
        }

        return CollectionSummaryResponse.from(copy);
    }

    @Transactional
    public CollectionFolderTreeDto createFolder(UUID collectionId, UUID userId, CreateFolderRequest request) {
        ApiCollection collection = requireOwnedCollection(collectionId, userId);
        CollectionFolder parent = null;
        if (request.parentFolderId() != null) {
            parent = folderRepository.findByIdAndCollectionId(request.parentFolderId(), collectionId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent folder not found in collection"));
        }
        CollectionFolder saved = folderRepository.save(CollectionFolder.builder()
            .collection(collection)
            .parentFolder(parent)
            .name(request.name().trim())
            .sortOrder(0)
            .build());
        return new CollectionFolderTreeDto(
            saved.getId(),
            parent != null ? parent.getId() : null,
            saved.getName(),
            List.of(),
            List.of(),
            saved.getCreatedAt(),
            saved.getUpdatedAt()
        );
    }

    @Transactional
    public CollectionFolderTreeDto updateFolder(
        UUID collectionId,
        UUID folderId,
        UUID userId,
        UpdateFolderRequest request
    ) {
        requireOwnedCollection(collectionId, userId);
        CollectionFolder folder = folderRepository.findByIdAndCollectionId(folderId, collectionId)
            .orElseThrow(() -> new ResourceNotFoundException("Folder not found"));
        folder.setName(request.name().trim());
        CollectionFolder saved = folderRepository.save(folder);
        return new CollectionFolderTreeDto(
            saved.getId(),
            saved.getParentFolder() != null ? saved.getParentFolder().getId() : null,
            saved.getName(),
            List.of(),
            List.of(),
            saved.getCreatedAt(),
            saved.getUpdatedAt()
        );
    }

    @Transactional
    public void deleteFolder(UUID collectionId, UUID folderId, UUID userId) {
        requireOwnedCollection(collectionId, userId);
        CollectionFolder folder = folderRepository.findByIdAndCollectionId(folderId, collectionId)
            .orElseThrow(() -> new ResourceNotFoundException("Folder not found"));
        folderRepository.delete(folder);
    }

    @Transactional
    public CollectionDetailResponse importPostmanCollection(UUID userId, PostmanImportRequest request) {
        JsonNode root = request.collectionJson();
        if (root == null || !root.isObject() || !root.has("info")) {
            throw new BadRequestException("INVALID_POSTMAN_COLLECTION", "Missing Postman 'info' section");
        }

        JsonNode info = root.get("info");
        String name = info.path("name").asString("Imported Collection").trim();
        if (name.isEmpty()) {
            name = "Imported Collection";
        }
        String description = info.path("description").asString(null);

        User owner = userService.findEntityById(userId);
        Workspace workspace = workspaceService.resolveWorkspaceOrPersonal(request.workspaceId(), userId);

        ApiCollection collection = collectionRepository.save(ApiCollection.builder()
            .workspace(workspace)
            .owner(owner)
            .name(name.length() > 150 ? name.substring(0, 150) : name)
            .description(description != null && description.length() > 1000 ? description.substring(0, 1000) : description)
            .build());

        JsonNode items = root.get("item");
        if (items != null && items.isArray()) {
            importPostmanItems(items, collection, null, owner, workspace);
        }

        return getCollectionDetail(collection.getId(), userId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> exportCollection(UUID collectionId, UUID userId) {
        CollectionDetailResponse detail = getCollectionDetail(collectionId, userId);

        Map<String, Object> info = new LinkedHashMap<>();
        info.put("_postman_id", detail.id().toString());
        info.put("name", detail.name());
        info.put("description", detail.description() != null ? detail.description() : "");
        info.put("schema", "https://schema.getpostman.com/json/collection/v2.1.0/collection.json");

        List<Map<String, Object>> items = new ArrayList<>();
        for (CollectionFolderTreeDto folder : detail.folders()) {
            items.add(exportFolder(folder));
        }
        for (ApiRequestResponse req : detail.requests()) {
            items.add(exportRequest(req));
        }

        Map<String, Object> export = new LinkedHashMap<>();
        export.put("info", info);
        export.put("item", items);
        return export;
    }

    @Transactional(readOnly = true)
    public ApiCollection requireOwnedCollection(UUID collectionId, UUID userId) {
        return collectionRepository.findByIdAndOwnerId(collectionId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Collection not found"));
    }

    private List<CollectionFolderTreeDto> buildFolderTree(
        UUID parentId,
        Map<UUID, List<CollectionFolder>> childrenByParent,
        Map<UUID, List<ApiRequestResponse>> requestsByFolder
    ) {
        List<CollectionFolder> children = childrenByParent.getOrDefault(parentId, List.of());
        List<CollectionFolderTreeDto> result = new ArrayList<>(children.size());
        for (CollectionFolder folder : children) {
            result.add(new CollectionFolderTreeDto(
                folder.getId(),
                parentId,
                folder.getName(),
                buildFolderTree(folder.getId(), childrenByParent, requestsByFolder),
                requestsByFolder.getOrDefault(folder.getId(), List.of()),
                folder.getCreatedAt(),
                folder.getUpdatedAt()
            ));
        }
        return result;
    }

    private void copyFoldersRecursively(
        UUID oldParentId,
        CollectionFolder newParent,
        ApiCollection targetCollection,
        Map<UUID, List<CollectionFolder>> foldersByParent,
        Map<UUID, CollectionFolder> oldToNewFolder
    ) {
        for (CollectionFolder oldFolder : foldersByParent.getOrDefault(oldParentId, List.of())) {
            CollectionFolder newFolder = folderRepository.save(CollectionFolder.builder()
                .collection(targetCollection)
                .parentFolder(newParent)
                .name(oldFolder.getName())
                .sortOrder(oldFolder.getSortOrder())
                .build());
            oldToNewFolder.put(oldFolder.getId(), newFolder);
            copyFoldersRecursively(oldFolder.getId(), newFolder, targetCollection, foldersByParent, oldToNewFolder);
        }
    }

    private ApiRequest copyRequestEntity(ApiRequest src, ApiCollection targetCollection, CollectionFolder targetFolder) {
        ApiRequest copy = ApiRequest.builder()
            .workspace(targetCollection.getWorkspace())
            .collection(targetCollection)
            .folder(targetFolder)
            .owner(src.getOwner())
            .name(src.getName())
            .description(src.getDescription())
            .method(src.getMethod())
            .url(src.getUrl())
            .bodyType(src.getBodyType())
            .rawBody(src.getRawBody())
            .authType(src.getAuthType())
            .authConfigEncrypted(src.getAuthConfigEncrypted())
            .timeoutMs(src.getTimeoutMs())
            .followRedirects(src.isFollowRedirects())
            .sortOrder(src.getSortOrder())
            .build();

        src.getHeaders().forEach(h -> copy.getHeaders().add(RequestHeader.builder()
            .request(copy)
            .headerKey(h.getHeaderKey())
            .headerValue(h.getHeaderValue())
            .enabled(h.isEnabled())
            .sortOrder(h.getSortOrder())
            .build()));

        src.getParameters().forEach(p -> copy.getParameters().add(RequestParameter.builder()
            .request(copy)
            .paramKey(p.getParamKey())
            .paramValue(p.getParamValue())
            .enabled(p.isEnabled())
            .sortOrder(p.getSortOrder())
            .build()));

        src.getAssertions().forEach(a -> copy.getAssertions().add(RequestAssertion.builder()
            .request(copy)
            .assertionType(a.getAssertionType())
            .target(a.getTarget())
            .expectedValue(a.getExpectedValue())
            .enabled(a.isEnabled())
            .build()));

        return copy;
    }

    private void importPostmanItems(
        JsonNode items,
        ApiCollection collection,
        CollectionFolder parentFolder,
        User owner,
        Workspace workspace
    ) {
        int order = 0;
        for (JsonNode item : items) {
            if (item.has("item") && item.get("item").isArray()) {
                String folderName = item.path("name").asString("Folder").trim();
                CollectionFolder folder = folderRepository.save(CollectionFolder.builder()
                    .collection(collection)
                    .parentFolder(parentFolder)
                    .name(folderName.isEmpty() ? "Folder" : folderName)
                    .sortOrder(order++)
                    .build());
                importPostmanItems(item.get("item"), collection, folder, owner, workspace);
            } else if (item.has("request")) {
                importPostmanRequest(item, collection, parentFolder, owner, workspace, order++);
            }
        }
    }

    private void importPostmanRequest(
        JsonNode item,
        ApiCollection collection,
        CollectionFolder folder,
        User owner,
        Workspace workspace,
        int sortOrder
    ) {
        String name = item.path("name").asString("Imported Request").trim();
        JsonNode reqNode = item.get("request");
        HttpMethodType method = parseHttpMethod(reqNode.path("method").asString("GET"));
        String url = extractPostmanUrl(reqNode.get("url"));

        BodyType bodyType = BodyType.NONE;
        String rawBody = null;
        JsonNode bodyNode = reqNode.get("body");
        if (bodyNode != null && bodyNode.isObject()) {
            String mode = bodyNode.path("mode").asString("");
            if ("raw".equalsIgnoreCase(mode)) {
                rawBody = bodyNode.path("raw").asString(null);
                String lang = bodyNode.path("options").path("raw").path("language").asString("json");
                bodyType = switch (lang.toLowerCase(Locale.ROOT)) {
                    case "xml" -> BodyType.XML;
                    case "text" -> BodyType.TEXT;
                    default -> BodyType.JSON;
                };
            } else if ("urlencoded".equalsIgnoreCase(mode) && bodyNode.has("urlencoded")) {
                bodyType = BodyType.FORM_URLENCODED;
                rawBody = encodePostmanFormPairs(bodyNode.get("urlencoded"));
            }
        }

        AuthType authType = AuthType.NONE;
        RequestAuthConfigDto authConfig = null;
        JsonNode authNode = reqNode.get("auth");
        if (authNode != null && authNode.isObject()) {
            String type = authNode.path("type").asString("").toLowerCase(Locale.ROOT);
            if ("bearer".equals(type)) {
                authType = AuthType.BEARER;
                authConfig = new RequestAuthConfigDto(
                    null, null, findPostmanAttr(authNode.get("bearer"), "token"),
                    null, null, null, null, null
                );
            } else if ("basic".equals(type)) {
                authType = AuthType.BASIC;
                authConfig = new RequestAuthConfigDto(
                    findPostmanAttr(authNode.get("basic"), "username"),
                    findPostmanAttr(authNode.get("basic"), "password"),
                    null, null, null, null, null, null
                );
            } else if ("apikey".equals(type)) {
                authType = AuthType.API_KEY;
                authConfig = new RequestAuthConfigDto(
                    null, null, null,
                    findPostmanAttr(authNode.get("apikey"), "key"),
                    findPostmanAttr(authNode.get("apikey"), "value"),
                    findPostmanAttr(authNode.get("apikey"), "in"),
                    null, null
                );
            }
        }

        ApiRequest entity = ApiRequest.builder()
            .workspace(workspace)
            .collection(collection)
            .folder(folder)
            .owner(owner)
            .name(name.isEmpty() ? "Imported Request" : name)
            .method(method)
            .url(url)
            .bodyType(bodyType)
            .rawBody(rawBody)
            .authType(authType)
            .authConfigEncrypted(apiRequestService.encryptAuthConfig(authType, authConfig))
            .timeoutMs(10000)
            .followRedirects(true)
            .sortOrder(sortOrder)
            .build();

        JsonNode headers = reqNode.get("header");
        if (headers != null && headers.isArray()) {
            int idx = 0;
            for (JsonNode h : headers) {
                String k = h.path("key").asString("");
                if (!k.isBlank()) {
                    entity.getHeaders().add(RequestHeader.builder()
                        .request(entity)
                        .headerKey(k.trim())
                        .headerValue(h.path("value").asString(""))
                        .enabled(!h.path("disabled").asBoolean(false))
                        .sortOrder(idx++)
                        .build());
                }
            }
        }

        JsonNode queryNode = reqNode.path("url").path("query");
        if (queryNode != null && queryNode.isArray()) {
            int idx = 0;
            for (JsonNode q : queryNode) {
                String k = q.path("key").asString("");
                if (!k.isBlank()) {
                    entity.getParameters().add(RequestParameter.builder()
                        .request(entity)
                        .paramKey(k.trim())
                        .paramValue(q.path("value").asString(""))
                        .enabled(!q.path("disabled").asBoolean(false))
                        .sortOrder(idx++)
                        .build());
                }
            }
        }

        apiRequestRepository.save(entity);
    }

    private String extractPostmanUrl(JsonNode urlNode) {
        if (urlNode == null || urlNode.isNull()) {
            return "https://example.com";
        }
        if (urlNode.isString()) {
            return urlNode.asString("https://example.com");
        }
        String raw = urlNode.path("raw").asString("");
        if (!raw.isBlank()) {
            int qIndex = raw.indexOf('?');
            return qIndex > 0 && urlNode.has("query") ? raw.substring(0, qIndex) : raw;
        }
        return "https://example.com";
    }

    private String encodePostmanFormPairs(JsonNode pairs) {
        List<String> parts = new ArrayList<>();
        for (JsonNode pair : pairs) {
            if (!pair.path("disabled").asBoolean(false)) {
                String k = pair.path("key").asString("");
                String v = pair.path("value").asString("");
                if (!k.isBlank()) {
                    parts.add(k + "=" + v);
                }
            }
        }
        return String.join("&", parts);
    }

    private String findPostmanAttr(JsonNode arrayNode, String key) {
        if (arrayNode == null || !arrayNode.isArray()) {
            return null;
        }
        for (JsonNode entry : arrayNode) {
            if (key.equalsIgnoreCase(entry.path("key").asString(""))) {
                return entry.path("value").asString(null);
            }
        }
        return null;
    }

    private HttpMethodType parseHttpMethod(String raw) {
        try {
            return HttpMethodType.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (Exception ex) {
            return HttpMethodType.GET;
        }
    }

    private Map<String, Object> exportFolder(CollectionFolderTreeDto folder) {
        List<Map<String, Object>> children = new ArrayList<>();
        for (CollectionFolderTreeDto sub : folder.folders()) {
            children.add(exportFolder(sub));
        }
        for (ApiRequestResponse req : folder.requests()) {
            children.add(exportRequest(req));
        }
        Map<String, Object> folderObj = new LinkedHashMap<>();
        folderObj.put("name", folder.name());
        folderObj.put("item", children);
        return folderObj;
    }

    private Map<String, Object> exportRequest(ApiRequestResponse req) {
        Map<String, Object> urlObj = new LinkedHashMap<>();
        urlObj.put("raw", req.url());
        urlObj.put("query", req.parameters().stream().map(p -> Map.of(
            "key", p.key(),
            "value", p.value() != null ? p.value() : "",
            "disabled", !Boolean.TRUE.equals(p.enabled())
        )).toList());

        Map<String, Object> reqObj = new LinkedHashMap<>();
        reqObj.put("method", req.method().name());
        reqObj.put("url", urlObj);
        reqObj.put("header", req.headers().stream().map(h -> Map.of(
            "key", h.key(),
            "value", h.value() != null ? h.value() : "",
            "disabled", !Boolean.TRUE.equals(h.enabled())
        )).toList());

        if (req.bodyType() != BodyType.NONE && req.rawBody() != null) {
            Map<String, Object> bodyObj = new LinkedHashMap<>();
            bodyObj.put("mode", req.bodyType() == BodyType.FORM_URLENCODED ? "urlencoded" : "raw");
            if (req.bodyType() != BodyType.FORM_URLENCODED) {
                bodyObj.put("raw", req.rawBody());
            }
            reqObj.put("body", bodyObj);
        }

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("name", req.name());
        item.put("request", reqObj);
        return item;
    }
}
