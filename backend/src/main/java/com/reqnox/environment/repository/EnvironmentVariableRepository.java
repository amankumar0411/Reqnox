package com.reqnox.environment.repository;

import com.reqnox.environment.entity.EnvironmentVariable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface EnvironmentVariableRepository extends JpaRepository<EnvironmentVariable, UUID> {

    Optional<EnvironmentVariable> findByIdAndEnvironmentId(UUID id, UUID environmentId);

    boolean existsByEnvironmentIdAndVarKey(UUID environmentId, String varKey);
}
