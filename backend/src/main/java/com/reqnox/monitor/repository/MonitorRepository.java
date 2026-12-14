package com.reqnox.monitor.repository;

import com.reqnox.monitor.entity.Monitor;
import com.reqnox.monitor.entity.MonitorStatus;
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

public interface MonitorRepository extends JpaRepository<Monitor, UUID> {

    Optional<Monitor> findByIdAndOwnerId(UUID id, UUID ownerId);

    long countByOwnerId(UUID ownerId);

    @Query("""
        SELECT m FROM Monitor m
        WHERE m.owner.id = :ownerId
          AND (:workspaceId IS NULL OR m.workspace.id = :workspaceId)
          AND (:status IS NULL OR m.status = :status)
        ORDER BY m.createdAt DESC
        """)
    Page<Monitor> findByOwnerFiltered(
        @Param("ownerId") UUID ownerId,
        @Param("workspaceId") UUID workspaceId,
        @Param("status") MonitorStatus status,
        Pageable pageable
    );

    List<Monitor> findAllByOwnerId(UUID ownerId);

    List<Monitor> findAllByOwnerIdAndWorkspaceId(UUID ownerId, UUID workspaceId);

    @Query("""
        SELECT m.id FROM Monitor m
        WHERE m.enabled = true
          AND m.nextRunAt <= :now
          AND (m.lockedUntil IS NULL OR m.lockedUntil < :now)
        ORDER BY m.nextRunAt ASC
        """)
    List<UUID> findDueMonitorIds(@Param("now") Instant now, Pageable pageable);

    @Modifying
    @Query("""
        UPDATE Monitor m
        SET m.lockedUntil = :leaseUntil,
            m.lockedBy = :workerId
        WHERE m.id = :monitorId
          AND m.enabled = true
          AND m.nextRunAt <= :now
          AND (m.lockedUntil IS NULL OR m.lockedUntil < :now)
        """)
    int claimDueMonitor(
        @Param("monitorId") UUID monitorId,
        @Param("workerId") String workerId,
        @Param("now") Instant now,
        @Param("leaseUntil") Instant leaseUntil
    );

    @Modifying
    @Query("""
        UPDATE Monitor m
        SET m.lockedUntil = :leaseUntil,
            m.lockedBy = :workerId
        WHERE m.id = :monitorId
          AND (m.lockedUntil IS NULL OR m.lockedUntil < :now)
        """)
    int claimMonitorForManualRun(
        @Param("monitorId") UUID monitorId,
        @Param("workerId") String workerId,
        @Param("now") Instant now,
        @Param("leaseUntil") Instant leaseUntil
    );
}
