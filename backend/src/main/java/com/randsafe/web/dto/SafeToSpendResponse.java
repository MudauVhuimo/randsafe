package com.randsafe.web.dto;

import com.randsafe.domain.SavingsIntensity;
import java.time.LocalDate;
import java.util.List;

public record SafeToSpendResponse(
        String cycleKey,
        LocalDate cycleStart,
        LocalDate cycleEnd,
        LocalDate nextPayday,
        long totalDays,
        long daysElapsed,
        long daysRemaining,
        long currentBalanceCents,
        long cycleIncomeCents,
        long rollingEssentialBaselineCents,
        long saveableSurplusCents,
        SavingsIntensity savingsIntensity,
        int surplusSavePercent,
        long autoSaveTargetCents,
        long actualSavedCents,
        long totalSpentCents,
        long essentialSpentCents,
        long wantsSpentCents,
        long feesSpentCents,
        long pendingSpentCents,
        long remainingBudgetCents,
        long safeToSpendPerDayCents,
        PaydayActionPlan paydayPlan,
        List<EnvelopeProgress> envelopes) {

    public record PaydayActionPlan(
            long lockInSavingsCents,
            long keepOnCardCents,
            long withdrawAsCashCents,
            long recurringSubscriptionsCents,
            long cardBufferCents,
            String summary) {}

    public record EnvelopeProgress(
            Long envelopeId,
            CategoryDto category,
            long limitCents,
            long spentCents,
            long remainingCents,
            int percentUsed,
            int alertThresholdPct,
            String status) {}
}
