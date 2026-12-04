package com.randsafe.web.dto;

import com.randsafe.domain.BudgetSettings;
import com.randsafe.domain.SavingsIntensity;
import java.time.Instant;

public record BudgetSettingsDto(
        int cycleStartDay,
        boolean adjustWeekendToPreviousFriday,
        SavingsIntensity savingsIntensity,
        int surplusSavePercent,
        boolean includePendingInSafeToSpend,
        Instant updatedAt) {

    public static BudgetSettingsDto from(BudgetSettings s) {
        return new BudgetSettingsDto(
                s.getCycleStartDay(),
                s.isAdjustWeekendToPreviousFriday(),
                s.getSavingsIntensity(),
                s.getSavingsIntensity().surplusSavePercent(),
                s.isIncludePendingInSafeToSpend(),
                s.getUpdatedAt());
    }
}
