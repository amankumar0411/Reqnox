package com.reqnox.alert.repository;

import com.reqnox.alert.entity.AlertChannel;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AlertChannelRepository extends JpaRepository<AlertChannel, UUID> {

    List<AlertChannel> findAllByOwnerIdOrderByCreatedAtDesc(UUID ownerId);

    List<AlertChannel> findAllByOwnerIdAndWorkspaceIdOrderByCreatedAtDesc(UUID ownerId, UUID workspaceId);

    Optional<AlertChannel> findByIdAndOwnerId(UUID id, UUID ownerId);
}
