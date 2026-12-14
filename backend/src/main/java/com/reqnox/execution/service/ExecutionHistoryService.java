package com.reqnox.execution.service;

import com.reqnox.common.dto.PagedResponse;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.execution.dto.ExecutionHistoryDto;
import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Queries, filters, deletes, and CSV-exports persisted execution history records.
 */
@Service
@RequiredArgsConstructor
public class ExecutionHistoryService {

    private final ExecutionRepository executionRepository;
    private final WorkspaceService workspaceService;

    @Transactional(readOnly = true)
    public PagedResponse<ExecutionHistoryDto> listExecutions(
        UUID userId,
        UUID workspaceId,
        UUID requestId,
        UUID monitorId,
        ExecutionType executionType,
        Integer statusCode,
        Instant from,
        Instant to,
        String search,
        Pageable pageable
    ) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        String normalizedSearch = (search == null || search.isBlank()) ? null : search.trim();
        Page<ExecutionHistoryDto> page = executionRepository.searchExecutions(
            userId, workspaceId, requestId, monitorId, executionType, statusCode, from, to, normalizedSearch, pageable
        ).map(e -> ExecutionHistoryDto.from(e, false));
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public ExecutionHistoryDto getExecution(UUID executionId, UUID userId) {
        Execution execution = executionRepository.findByIdAndOwnerId(executionId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Execution record not found"));
        return ExecutionHistoryDto.from(execution, true);
    }

    @Transactional
    public void deleteExecution(UUID executionId, UUID userId) {
        Execution execution = executionRepository.findByIdAndOwnerId(executionId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Execution record not found"));
        executionRepository.delete(execution);
    }

    @Transactional
    public int clearHistory(UUID userId, UUID workspaceId) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        return executionRepository.deleteAllByOwnerAndOptionalWorkspace(userId, workspaceId);
    }

    @Transactional(readOnly = true)
    public String exportCsv(
        UUID userId,
        UUID workspaceId,
        UUID requestId,
        UUID monitorId,
        ExecutionType executionType,
        Integer statusCode,
        Instant from,
        Instant to,
        String search
    ) {
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
        }
        String normalizedSearch = (search == null || search.isBlank()) ? null : search.trim();
        List<Execution> rows = executionRepository.searchExecutions(
            userId, workspaceId, requestId, monitorId, executionType, statusCode, from, to, normalizedSearch,
            PageRequest.of(0, 5000)
        ).getContent();

        StringBuilder csv = new StringBuilder();
        csv.append("id,executedAt,executionType,method,targetUrl,statusCode,success,responseTimeMs,responseSizeBytes,errorCategory,errorMessage\n");
        for (Execution e : rows) {
            csv.append(csvEscape(e.getId().toString())).append(',')
                .append(csvEscape(e.getExecutedAt().toString())).append(',')
                .append(csvEscape(e.getExecutionType().name())).append(',')
                .append(csvEscape(e.getMethod().name())).append(',')
                .append(csvEscape(e.getTargetUrl())).append(',')
                .append(e.getStatusCode() != null ? e.getStatusCode() : "").append(',')
                .append(e.isSuccess()).append(',')
                .append(e.getResponseTimeMs()).append(',')
                .append(e.getResponseSizeBytes()).append(',')
                .append(csvEscape(e.getErrorCategory() != null ? e.getErrorCategory().name() : "")).append(',')
                .append(csvEscape(e.getErrorMessage()))
                .append('\n');
        }
        return csv.toString();
    }

    private String csvEscape(String value) {
        if (value == null) {
            return "";
        }
        String sanitized = value;
        // Neutralize spreadsheet formula injection on export
        if (!sanitized.isEmpty() && "=+-@".indexOf(sanitized.charAt(0)) >= 0) {
            sanitized = "'" + sanitized;
        }
        boolean needsQuotes = sanitized.contains(",") || sanitized.contains("\"") || sanitized.contains("\n") || sanitized.contains("\r");
        if (!needsQuotes) {
            return sanitized;
        }
        return "\"" + sanitized.replace("\"", "\"\"") + "\"";
    }
}
