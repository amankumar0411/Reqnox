package com.reqnox.user.dto;

import com.reqnox.user.entity.AccountStatus;
import com.reqnox.user.entity.RoleEntity;
import com.reqnox.user.entity.User;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Public user profile representation; never exposes password hashes or tokens.
 */
@Schema(description = "Public user profile")
public record UserResponse(
    UUID id,
    String fullName,
    String email,
    List<String> roles,
    AccountStatus accountStatus,
    Instant createdAt,
    Instant updatedAt
) {
    public static UserResponse from(User user) {
        List<String> roleNames = user.getRoles().stream()
            .map(RoleEntity::getName)
            .map(Enum::name)
            .sorted()
            .toList();
        return new UserResponse(
            user.getId(),
            user.getFullName(),
            user.getEmail(),
            roleNames,
            user.getAccountStatus(),
            user.getCreatedAt(),
            user.getUpdatedAt()
        );
    }
}
