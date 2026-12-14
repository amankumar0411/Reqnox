package com.reqnox.notification.repository;

import com.reqnox.notification.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    @Query("""
        SELECT n FROM Notification n
        WHERE n.user.id = :userId
          AND (:unreadOnly = false OR n.read = false)
        ORDER BY n.createdAt DESC
        """)
    Page<Notification> findByUserFiltered(
        @Param("userId") UUID userId,
        @Param("unreadOnly") boolean unreadOnly,
        Pageable pageable
    );

    Optional<Notification> findByIdAndUserId(UUID id, UUID userId);

    long countByUserIdAndReadFalse(UUID userId);

    @Modifying
    @Query("""
        UPDATE Notification n
        SET n.read = true, n.readAt = :readAt
        WHERE n.user.id = :userId AND n.read = false
        """)
    int markAllReadByUserId(@Param("userId") UUID userId, @Param("readAt") Instant readAt);
}
