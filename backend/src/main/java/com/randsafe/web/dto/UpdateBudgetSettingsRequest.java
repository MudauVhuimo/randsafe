package com.randsafe.web.dto;

import com.randsafe.domain.SavingsIntensity;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record UpdateBudgetSettingsRequest(
        @Min(1) @Max(28) int cycleStartDay,
        boolean adjustWeekendToPreviousFriday,
        @NotNull SavingsIntensity savingsIntensity,
        boolean includePendingInSafeToSpend) {}
