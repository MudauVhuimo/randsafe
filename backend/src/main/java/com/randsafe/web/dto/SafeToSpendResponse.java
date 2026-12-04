package com.randsafe.web.dto;

import com.randsafe.domain.SavingsIntensity;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record SafeToSpendResponse(
        String cycleKey,
        LocalDate cycleStart,
        LocalDate cycleEnd,
        LocalDate nextPayday,
        long totalDays,
        long daysElapsed,
        long daysRemaining,
        long settledBalanceCents,
        long currentBalanceCents,
        long cycleIncomeCents,
        long extraIncomeCents,
        long excludedDepositsCents,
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
        long remainingSubscriptionsDueCents,
        PaydayActionPlan paydayPlan,
        List<EnvelopeProgress> envelopes,
        List<DepositItem> cycleDeposits,
        List<SubscriptionScheduleItem> upcomingSubscriptions) {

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

    public record DepositItem(
            UUID id,
            LocalDateTime transactionAt,
            String displayName,
            String description,
            String originalDescription,
            long amountCents,
            boolean countedAsIncome,
            String incomeBucket,
            CategoryDto category) {}

    public record SubscriptionScheduleItem(
            String merchant,
            String searchKeyword,
            long expectedAmountCents,
            int typicalDayOfMonth,
            LocalDate dueDateInCycle,
            long daysAfterPayday,
            long daysUntilDue,
            boolean paidThisCycle) {}
}
