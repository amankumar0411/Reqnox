package com.reqnox.incident.repository;

import com.reqnox.incident.entity.Incident;
import com.reqnox.incident.entity.IncidentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface IncidentRepository extends JpaRepository<Incident, UUID> {

    @EntityGraph(attributePaths = {"monitor", "workspace"})
    Optional<Incident> findByIdAndOwnerId(UUID id, UUID ownerId);

    Optional<Incident> findFirstByMonitorIdAndStatusInOrderByStartedAtDesc(
        UUID monitorId,
        Collection<IncidentStatus> statuses
    );

    @EntityGraph(attributePaths = {"monitor", "workspace"})
    @Query("""
        SELECT i FROM Incident i
        WHERE i.owner.id = :ownerId
          AND (:workspaceId IS NULL OR i.workspace.id = :workspaceId)
          AND (:monitorId IS NULL OR i.monitor.id = :monitorId)
          AND (:status IS NULL OR i.status = :status)
        ORDER BY i.startedAt DESC
        """)
    Page<Incident> findFiltered(
        @Param("ownerId") UUID ownerId,
        @Param("workspaceId") UUID workspaceId,
        @Param("monitorId") UUID monitorId,
        @Param("status") IncidentStatus status,
        Pageable pageable
    );

    long countByOwnerIdAndStatusIn(UUID ownerId, Collection<IncidentStatus> statuses);

    List<Incident> findByOwnerIdAndStartedAtBetween(UUID ownerId, Instant from, Instant to);
}
