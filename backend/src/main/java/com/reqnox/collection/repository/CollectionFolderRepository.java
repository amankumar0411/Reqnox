package com.reqnox.collection.repository;

import com.reqnox.collection.entity.CollectionFolder;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CollectionFolderRepository extends JpaRepository<CollectionFolder, UUID> {

    List<CollectionFolder> findAllByCollectionIdOrderBySortOrderAscCreatedAtAsc(UUID collectionId);

    Optional<CollectionFolder> findByIdAndCollectionId(UUID id, UUID collectionId);
}
