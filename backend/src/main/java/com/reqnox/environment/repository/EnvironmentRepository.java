package com.reqnox.environment.repository;

import com.reqnox.environment.entity.Environment;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EnvironmentRepository extends JpaRepository<Environment, UUID> {

    @EntityGraph(attributePaths = "variables")
    List<Environment> findAllByOwnerIdOrderByCreatedAtDesc(UUID ownerId);

    @EntityGraph(attributePaths = "variables")
    List<Environment> findAllByWorkspaceIdAndOwnerIdOrderByCreatedAtDesc(UUID workspaceId, UUID ownerId);

    @EntityGraph(attributePaths = "variables")
    Optional<Environment> findByIdAndOwnerId(UUID id, UUID ownerId);
}
