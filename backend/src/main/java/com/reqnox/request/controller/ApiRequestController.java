package com.reqnox.request.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.execution.dto.ExecuteRequestDto;
import com.reqnox.execution.dto.ExecuteSavedRequestDto;
import com.reqnox.execution.dto.ExecutionResponse;
import com.reqnox.execution.service.HttpExecutionService;
import com.reqnox.request.dto.ApiRequestResponse;
import com.reqnox.request.dto.CurlImportRequest;
import com.reqnox.request.dto.SaveApiRequestDto;
import com.reqnox.request.dto.UpdateApiRequestDto;
import com.reqnox.request.service.ApiRequestService;
import com.reqnox.request.service.CurlParserService;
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

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/requests")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "API Requests", description = "Saved API requests, secure execution engine, assertions, and cURL import")
public class ApiRequestController {

    private final ApiRequestService apiRequestService;
    private final HttpExecutionService httpExecutionService;
    private final CurlParserService curlParserService;

    @PostMapping
    @Operation(summary = "Save a new API request")
    public ResponseEntity<ApiResponse<ApiRequestResponse>> createRequest(
        Authentication authentication,
        @Valid @RequestBody SaveApiRequestDto request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiResponse.ok("API request saved successfully", apiRequestService.createRequest(userId, request)));
    }

    @GetMapping
    @Operation(summary = "List and search saved API requests")
    public ResponseEntity<ApiResponse<PagedResponse<ApiRequestResponse>>> listRequests(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(required = false) UUID collectionId,
        @RequestParam(required = false) UUID folderId,
        @RequestParam(required = false) String search,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            apiRequestService.listRequests(userId, workspaceId, collectionId, folderId, search, pageable)
        ));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get saved API request details")
    public ResponseEntity<ApiResponse<ApiRequestResponse>> getRequest(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(apiRequestService.getRequest(id, userId)));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update or move saved API request")
    public ResponseEntity<ApiResponse<ApiRequestResponse>> updateRequest(
        Authentication authentication,
        @PathVariable UUID id,
        @Valid @RequestBody UpdateApiRequestDto request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            "API request updated successfully",
            apiRequestService.updateRequest(id, userId, request)
        ));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete saved API request")
    public ResponseEntity<ApiResponse<Void>> deleteRequest(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        apiRequestService.deleteRequest(id, userId);
        return ResponseEntity.ok(ApiResponse.message("API request deleted successfully"));
    }

    @PostMapping("/execute")
    @Operation(summary = "Execute an ad-hoc HTTP request through the SSRF-protected engine")
    public ResponseEntity<ApiResponse<ExecutionResponse>> executeAdHoc(
        Authentication authentication,
        @Valid @RequestBody ExecuteRequestDto request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(
            "Request executed successfully",
            httpExecutionService.executeAdHoc(userId, request)
        ));
    }

    @PostMapping("/{id}/execute")
    @Operation(summary = "Execute a saved API request")
    public ResponseEntity<ApiResponse<ExecutionResponse>> executeSaved(
        Authentication authentication,
        @PathVariable UUID id,
        @RequestBody(required = false) ExecuteSavedRequestDto options
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        UUID envId = options != null ? options.environmentId() : null;
        Boolean captureBody = options != null ? options.captureResponseBody() : null;
        return ResponseEntity.ok(ApiResponse.ok(
            "Request executed successfully",
            httpExecutionService.executeSavedRequest(userId, id, envId, captureBody)
        ));
    }

    @PostMapping("/import-curl")
    @Operation(summary = "Parse a cURL command safely without shell execution and optionally save it")
    public ResponseEntity<ApiResponse<Object>> importCurl(
        Authentication authentication,
        @Valid @RequestBody CurlImportRequest request
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        SaveApiRequestDto parsed = curlParserService.parse(
            request.curlCommand(),
            request.workspaceId(),
            request.collectionId(),
            request.folderId(),
            request.name()
        );
        if (Boolean.TRUE.equals(request.save())) {
            ApiRequestResponse saved = apiRequestService.createRequest(userId, parsed);
            return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("cURL command imported and saved", saved));
        }
        return ResponseEntity.ok(ApiResponse.ok("cURL command parsed successfully", parsed));
    }
}
