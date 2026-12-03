package com.randsafe.repository;

import com.randsafe.domain.BudgetSettings;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BudgetSettingsRepository extends JpaRepository<BudgetSettings, Long> {}
