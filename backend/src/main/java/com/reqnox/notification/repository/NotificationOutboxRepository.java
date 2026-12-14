package com.reqnox.notification.repository;

import com.reqnox.notification.entity.NotificationOutbox;
import com.reqnox.notification.entity.OutboxStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface NotificationOutboxRepository extends JpaRepository<NotificationOutbox, UUID> {

    @EntityGraph(attributePaths = {"channel", "owner"})
    @Query("""
        SELECT o FROM NotificationOutbox o
        WHERE o.status IN :statuses
          AND o.nextAttemptAt <= :now
        ORDER BY o.nextAttemptAt ASC
        """)
    List<NotificationOutbox> findDueOutboxItems(
        @Param("statuses") Collection<OutboxStatus> statuses,
        @Param("now") Instant now,
        Pageable pageable
    );

    boolean existsByDedupKeyAndCreatedAtAfter(String dedupKey, Instant cutoff);
}
