package com.randsafe.repository;

import com.randsafe.domain.CategoryRule;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryRuleRepository extends JpaRepository<CategoryRule, Long> {
    List<CategoryRule> findByActiveTrueOrderByPriorityAscIdAsc();
    List<CategoryRule> findAllByOrderByPriorityAscIdAsc();
}
