package com.reqnox.auth.repository;

import com.reqnox.auth.entity.PasswordResetToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, UUID> {

    Optional<PasswordResetToken> findByTokenHash(String tokenHash);

    @Modifying
    @Query("""
        UPDATE PasswordResetToken prt
        SET prt.used = true, prt.usedAt = :usedAt
        WHERE prt.user.id = :userId AND prt.used = false
        """)
    int invalidateAllUnusedByUserId(@Param("userId") UUID userId, @Param("usedAt") Instant usedAt);
}
