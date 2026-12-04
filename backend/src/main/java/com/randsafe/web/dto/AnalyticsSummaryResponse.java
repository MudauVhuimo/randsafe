package com.randsafe.web.dto;

import java.util.List;

public record AnalyticsSummaryResponse(
        String cycleKey,
        int monthsAnalyzed,
        List<CategorySpend> categoryBreakdown,
        List<MonthlyTrend> monthlyTrends,
        MoneyLeaks moneyLeaks,
        StingReport stingReport) {

    public record CategorySpend(
            CategoryDto category,
            long spentCents,
            int transactionCount,
            double percentOfTotal) {}

    public record MonthlyTrend(
            String cycleKey,
            long incomeCents,
            long essentialCents,
            long wantsCents,
            long feesCents,
            long savedCents,
            long netCents) {}

    public record MerchantLeak(
            String merchant,
            long totalSpentCents,
            int swipeCount) {}

    public record MoneyLeaks(
            long wantsTotalCents,
            long bankFeesTotalCents,
            long smallSwipesUnderR50TotalCents,
            int smallSwipesCount,
            long recurringMonthlyCents,
            long recurringAnnualizedCents,
            List<MerchantLeak> topImpulseMerchants) {}

    public record StingReport(
            long totalIncomePeriodCents,
            long totalWantsPeriodCents,
            long totalFeesPeriodCents,
            long actualSavedPeriodCents,
            long responsibleSaveTargetPeriodCents,
            long missedSavingsCents,
            String headline) {}
}
