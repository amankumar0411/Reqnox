package com.reqnox.collection.controller;

import com.reqnox.collection.dto.CollectionDetailResponse;
import com.reqnox.collection.dto.CollectionFolderTreeDto;
import com.reqnox.collection.dto.CollectionSummaryResponse;
import com.reqnox.collection.dto.CreateCollectionRequest;
import com.reqnox.collection.dto.CreateFolderRequest;
import com.reqnox.collection.dto.PostmanImportRequest;
import com.reqnox.collection.dto.UpdateCollectionRequest;
import com.reqnox.collection.dto.UpdateFolderRequest;
import com.reqnox.collection.service.CollectionService;
import com.reqnox.common.dto.ApiResponse;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/collections")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Collections", description = "Postman-style collections, nested folders, and v2.1 import/export")
public class CollectionController {

    private final CollectionService collectionService;

    @GetMapping
    @Operation(summary = "List and search collections")
    public ResponseEntity<ApiResponse<PagedResponse<CollectionSummaryResponse>>> listCollections(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(required = false) String search,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(collectionService.listCollections(userId, workspaceId, search, pageable)));
    }

    @PostMapping
    @Operation(summary = "Create collection")
    public ResponseEntity<ApiResponse<CollectionSummaryResponse>> createCollection(
        Authentication authentication,
        @Valid @RequestBody CreateCollectionRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Collection created successfully", collectionService.createCollection(userId, request)));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get collection tree including nested folders and saved requests")
    public ResponseEntity<ApiResponse<CollectionDetailResponse>> getCollection(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(collectionService.getCollectionDetail(id, userId)));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Rename or update collection")
    public ResponseEntity<ApiResponse<CollectionSummaryResponse>> updateCollection(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody UpdateCollectionRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(
            ApiResponse.ok("Collection updated successfully", collectionService.updateCollection(id, userId, request))
        );
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete collection")
    public ResponseEntity<ApiResponse<Void>> deleteCollection(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        collectionService.deleteCollection(id, userId);
        return ResponseEntity.ok(ApiResponse.message("Collection deleted successfully"));
    }

    @PostMapping("/{id}/duplicate")
    @Operation(summary = "Duplicate collection with folders and requests")
    public ResponseEntity<ApiResponse<CollectionSummaryResponse>> duplicateCollection(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Collection duplicated successfully", collectionService.duplicateCollection(id, userId)));
    }

    @PostMapping("/import")
    @Operation(summary = "Import Postman Collection v2.1 JSON")
    public ResponseEntity<ApiResponse<CollectionDetailResponse>> importPostmanCollection(
        Authentication authentication,
        @Valid @RequestBody PostmanImportRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Collection imported successfully", collectionService.importPostmanCollection(userId, request)));
    }

    @GetMapping("/{id}/export")
    @Operation(summary = "Export collection as Postman Collection v2.1 JSON")
    public ResponseEntity<Map<String, Object>> exportCollection(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(collectionService.exportCollection(id, userId));
    }

    @PostMapping("/{id}/folders")
    @Operation(summary = "Create folder inside collection")
    public ResponseEntity<ApiResponse<CollectionFolderTreeDto>> createFolder(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody CreateFolderRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("Folder created successfully", collectionService.createFolder(id, userId, request)));
    }

    @PatchMapping("/{id}/folders/{folderId}")
    @Operation(summary = "Rename collection folder")
    public ResponseEntity<ApiResponse<CollectionFolderTreeDto>> updateFolder(
        Authentication authentication,
        @PathVariable UUID id,
        @PathVariable UUID folderId,
        @Valid @RequestBody UpdateFolderRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(
            ApiResponse.ok("Folder updated successfully", collectionService.updateFolder(id, folderId, userId, request))
        );
    }

    @DeleteMapping("/{id}/folders/{folderId}")
    @Operation(summary = "Delete collection folder")
    public ResponseEntity<ApiResponse<Void>> deleteFolder(
        Authentication authentication,
        @PathVariable UUID id,
        @PathVariable UUID folderId
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        collectionService.deleteFolder(id, folderId, userId);
        return ResponseEntity.ok(ApiResponse.message("Folder deleted successfully"));
    }
}
