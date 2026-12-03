package com.randsafe.repository;

import com.randsafe.domain.BudgetEnvelope;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BudgetEnvelopeRepository extends JpaRepository<BudgetEnvelope, Long> {
    List<BudgetEnvelope> findByCycleKeyOrderByIdAsc(String cycleKey);
    Optional<BudgetEnvelope> findByCategoryIdAndCycleKey(Long categoryId, String cycleKey);
}
