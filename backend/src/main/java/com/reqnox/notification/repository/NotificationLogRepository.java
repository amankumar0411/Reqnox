package com.reqnox.notification.repository;

import com.reqnox.notification.entity.NotificationLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.UUID;

public interface NotificationLogRepository extends JpaRepository<NotificationLog, UUID> {

    Page<NotificationLog> findByOwnerIdOrderByDeliveredAtDesc(UUID ownerId, Pageable pageable);

    @Modifying
    @Query("DELETE FROM NotificationLog l WHERE l.deliveredAt < :cutoff")
    int deleteOlderThan(@Param("cutoff") Instant cutoff);
}
