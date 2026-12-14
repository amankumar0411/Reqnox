package com.reqnox.collection.repository;

import com.reqnox.collection.entity.ApiCollection;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface ApiCollectionRepository extends JpaRepository<ApiCollection, UUID> {

    Optional<ApiCollection> findByIdAndOwnerId(UUID id, UUID ownerId);

    @Query("""
        SELECT c FROM ApiCollection c
        WHERE c.owner.id = :ownerId
          AND (:workspaceId IS NULL OR c.workspace.id = :workspaceId)
          AND (:search IS NULL OR LOWER(c.name) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(COALESCE(c.description, '')) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY c.updatedAt DESC
        """)
    Page<ApiCollection> searchCollections(
        @Param("ownerId") UUID ownerId,
        @Param("workspaceId") UUID workspaceId,
        @Param("search") String search,
        Pageable pageable
    );
}
