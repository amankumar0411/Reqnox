package com.reqnox.request.repository;

import com.reqnox.request.entity.ApiRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ApiRequestRepository extends JpaRepository<ApiRequest, UUID> {

    Optional<ApiRequest> findByIdAndOwnerId(UUID id, UUID ownerId);

    List<ApiRequest> findAllByCollectionIdAndOwnerIdOrderBySortOrderAscCreatedAtAsc(UUID collectionId, UUID ownerId);

    @Query("""
        SELECT r FROM ApiRequest r
        WHERE r.owner.id = :ownerId
          AND (:workspaceId IS NULL OR r.workspace.id = :workspaceId)
          AND (:collectionId IS NULL OR r.collection.id = :collectionId)
          AND (:folderId IS NULL OR r.folder.id = :folderId)
          AND (:search IS NULL OR LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(r.url) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY r.updatedAt DESC
        """)
    Page<ApiRequest> searchRequests(
        @Param("ownerId") UUID ownerId,
        @Param("workspaceId") UUID workspaceId,
        @Param("collectionId") UUID collectionId,
        @Param("folderId") UUID folderId,
        @Param("search") String search,
        Pageable pageable
    );
}
