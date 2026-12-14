package com.reqnox.execution.controller;

import com.reqnox.common.dto.ApiResponse;
import com.reqnox.common.dto.PagedResponse;
import com.reqnox.execution.dto.ExecutionHistoryDto;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.execution.service.ExecutionHistoryService;
import com.reqnox.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/executions")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Executions", description = "Execution history, filtering, cleanup, and CSV export")
public class ExecutionController {

    private final ExecutionHistoryService executionHistoryService;

    @GetMapping
    @Operation(summary = "List and filter execution history")
    public ResponseEntity<ApiResponse<PagedResponse<ExecutionHistoryDto>>> listExecutions(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(required = false) UUID requestId,
        @RequestParam(required = false) UUID monitorId,
        @RequestParam(required = false) ExecutionType executionType,
        @RequestParam(required = false) Integer statusCode,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to,
        @RequestParam(required = false) String search,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(executionHistoryService.listExecutions(
            userId, workspaceId, requestId, monitorId, executionType, statusCode, from, to, search, pageable
        )));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get execution record details")
    public ResponseEntity<ApiResponse<ExecutionHistoryDto>> getExecution(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        return ResponseEntity.ok(ApiResponse.ok(executionHistoryService.getExecution(id, userId)));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete single execution record")
    public ResponseEntity<ApiResponse<Void>> deleteExecution(
        Authentication authentication,
        @PathVariable UUID id
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        executionHistoryService.deleteExecution(id, userId);
        return ResponseEntity.ok(ApiResponse.message("Execution record deleted"));
    }

    @DeleteMapping
    @Operation(summary = "Clear execution history (optionally scoped to workspace)")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> clearHistory(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        int deleted = executionHistoryService.clearHistory(userId, workspaceId);
        return ResponseEntity.ok(ApiResponse.ok("Execution history cleared", Map.of("deletedCount", deleted)));
    }

    @GetMapping(value = "/export", produces = "text/csv")
    @Operation(summary = "Export filtered execution history as CSV")
    public ResponseEntity<byte[]> exportCsv(
        Authentication authentication,
        @RequestParam(required = false) UUID workspaceId,
        @RequestParam(required = false) UUID requestId,
        @RequestParam(required = false) UUID monitorId,
        @RequestParam(required = false) ExecutionType executionType,
        @RequestParam(required = false) Integer statusCode,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to,
        @RequestParam(required = false) String search
    ) {
        UUID userId = SecurityUtils.requireUserId(authentication);
        String csv = executionHistoryService.exportCsv(
            userId, workspaceId, requestId, monitorId, executionType, statusCode, from, to, search
        );
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"reqnox-executions.csv\"")
            .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
            .body(csv.getBytes(StandardCharsets.UTF_8));
    }
}
