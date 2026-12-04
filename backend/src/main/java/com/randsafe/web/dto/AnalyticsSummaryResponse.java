package com.randsafe.web.dto;

import java.time.LocalDate;
import java.util.List;

public record AnalyticsSummaryResponse(
        String cycleKey,
        LocalDate windowStart,
        LocalDate windowEnd,
        int monthsAnalyzed,
        int cyclesWithData,
        long avgMonthlyEssentialCents,
        long avgMonthlyDiscretionaryCents,
        List<CategorySpend> categoryBreakdown,
        List<CategoryAverage> categoryAverages,
        List<MonthlyTrend> monthlyTrends,
        MoneyLeaks moneyLeaks,
        StingReport stingReport) {

    public record CategorySpend(
            CategoryDto category,
            long spentCents,
            int transactionCount,
            double percentOfTotal) {}

    public record CategoryAverage(
            CategoryDto category,
            long monthlyAverageCents,
            long periodTotalCents,
            long currentCycleCents,
            int monthsPresent,
            double percentOfAvgSpend,
            boolean fixedEssential) {}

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
            String searchKeyword,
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

    public record SavingsExample(
            String title,
            long monthlySavingsCents,
            long annualSavingsCents,
            String detail) {}

    public record StingReport(
            long totalIncomePeriodCents,
            long totalWantsPeriodCents,
            long totalFeesPeriodCents,
            long actualSavedPeriodCents,
            long responsibleSaveTargetPeriodCents,
            long missedSavingsCents,
            String headline,
            List<SavingsExample> concreteExamples) {}
}
