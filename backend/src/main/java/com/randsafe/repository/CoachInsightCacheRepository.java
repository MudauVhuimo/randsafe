package com.randsafe.repository;

import com.randsafe.domain.CoachInsightCache;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CoachInsightCacheRepository extends JpaRepository<CoachInsightCache, UUID> {
    Optional<CoachInsightCache> findFirstByCycleKeyOrderByCreatedAtDesc(String cycleKey);
}
