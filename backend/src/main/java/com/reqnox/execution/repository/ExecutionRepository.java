package com.reqnox.execution.repository;

import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.entity.ExecutionType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExecutionRepository extends JpaRepository<Execution, UUID> {

    Optional<Execution> findByIdAndOwnerId(UUID id, UUID ownerId);

    @Query("""
        SELECT e FROM Execution e
        WHERE e.owner.id = :ownerId
          AND (:workspaceId IS NULL OR e.workspace.id = :workspaceId)
          AND (:requestId IS NULL OR e.requestId = :requestId)
          AND (:monitorId IS NULL OR e.monitorId = :monitorId)
          AND (:executionType IS NULL OR e.executionType = :executionType)
          AND (:statusCode IS NULL OR e.statusCode = :statusCode)
          AND (:fromTime IS NULL OR e.executedAt >= :fromTime)
          AND (:toTime IS NULL OR e.executedAt <= :toTime)
          AND (:search IS NULL OR LOWER(e.targetUrl) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(COALESCE(e.requestName, '')) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY e.executedAt DESC
        """)
    Page<Execution> searchExecutions(
        @Param("ownerId") UUID ownerId,
        @Param("workspaceId") UUID workspaceId,
        @Param("requestId") UUID requestId,
        @Param("monitorId") UUID monitorId,
        @Param("executionType") ExecutionType executionType,
        @Param("statusCode") Integer statusCode,
        @Param("fromTime") Instant fromTime,
        @Param("toTime") Instant toTime,
        @Param("search") String search,
        Pageable pageable
    );

    @Query("""
        SELECT e FROM Execution e
        WHERE e.owner.id = :ownerId
          AND (:workspaceId IS NULL OR e.workspace.id = :workspaceId)
          AND (:fromTime IS NULL OR e.executedAt >= :fromTime)
          AND (:toTime IS NULL OR e.executedAt <= :toTime)
        ORDER BY e.executedAt ASC
        """)
    List<Execution> findForAnalytics(
        @Param("ownerId") UUID ownerId,
        @Param("workspaceId") UUID workspaceId,
        @Param("fromTime") Instant fromTime,
        @Param("toTime") Instant toTime
    );

    List<Execution> findTop20ByOwnerIdOrderByExecutedAtDesc(UUID ownerId);

    Page<Execution> findByMonitorIdAndOwnerIdOrderByExecutedAtDesc(UUID monitorId, UUID ownerId, Pageable pageable);

    List<Execution> findByMonitorIdAndExecutedAtBetweenOrderByExecutedAtAsc(UUID monitorId, Instant from, Instant to);

    @Modifying
    @Query("DELETE FROM Execution e WHERE e.owner.id = :ownerId AND (:workspaceId IS NULL OR e.workspace.id = :workspaceId)")
    int deleteAllByOwnerAndOptionalWorkspace(@Param("ownerId") UUID ownerId, @Param("workspaceId") UUID workspaceId);

    @Modifying
    @Query("DELETE FROM Execution e WHERE e.executedAt < :cutoff")
    int deleteOlderThan(@Param("cutoff") Instant cutoff);
}
