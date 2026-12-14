package com.reqnox.alert.repository;

import com.reqnox.alert.entity.AlertRule;
import com.reqnox.common.event.AlertEventType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface AlertRuleRepository extends JpaRepository<AlertRule, UUID> {

    List<AlertRule> findAllByChannelId(UUID channelId);

    void deleteAllByChannelId(UUID channelId);

    @EntityGraph(attributePaths = "channel")
    @Query("""
        SELECT r FROM AlertRule r
        WHERE r.owner.id = :ownerId
          AND r.eventType = :eventType
          AND r.enabled = true
          AND r.channel.enabled = true
          AND (:workspaceId IS NULL OR r.workspace.id = :workspaceId)
          AND (r.monitorId IS NULL OR r.monitorId = :monitorId)
        """)
    List<AlertRule> findMatchingActiveRules(
        @Param("ownerId") UUID ownerId,
        @Param("workspaceId") UUID workspaceId,
        @Param("monitorId") UUID monitorId,
        @Param("eventType") AlertEventType eventType
    );
}
