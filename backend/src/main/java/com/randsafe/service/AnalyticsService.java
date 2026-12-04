package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.BudgetSettings;
import com.randsafe.domain.Category;
import com.randsafe.domain.SpendingGroup;
import com.randsafe.service.PaydayCycleCalculator.PaydayCycle;
import com.randsafe.web.dto.AnalyticsSummaryResponse;
import com.randsafe.web.dto.AnalyticsSummaryResponse.CategoryAverage;
import com.randsafe.web.dto.AnalyticsSummaryResponse.CategorySpend;
import com.randsafe.web.dto.AnalyticsSummaryResponse.MerchantLeak;
import com.randsafe.web.dto.AnalyticsSummaryResponse.MoneyLeaks;
import com.randsafe.web.dto.AnalyticsSummaryResponse.MonthlyTrend;
import com.randsafe.web.dto.AnalyticsSummaryResponse.SavingsExample;
import com.randsafe.web.dto.AnalyticsSummaryResponse.StingReport;
import com.randsafe.web.dto.CategoryDto;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AnalyticsService {

    private static final long SMALL_SWIPE_THRESHOLD_CENTS = 5_000L; // R50.00

    private final BudgetService budgetService;
    private final PaydayCycleCalculator cycleCalculator;

    public AnalyticsService(BudgetService budgetService, PaydayCycleCalculator cycleCalculator) {
        this.budgetService = budgetService;
        this.cycleCalculator = cycleCalculator;
    }

    @Transactional(readOnly = true)
    public AnalyticsSummaryResponse buildSummary(String optionalCycleKey, int months, LocalDate today) {
        BudgetSettings settings = budgetService.loadSettingsEntity();
        PaydayCycle targetCycle = budgetService.resolveCycle(optionalCycleKey, today, settings);
        int clampedMonths = Math.min(Math.max(1, months), 24);

        List<BankTransaction> targetTxs = budgetService.fetchTransactionsForCycle(targetCycle);
        List<CategorySpend> categoryBreakdown = computeCategoryBreakdown(targetTxs, settings);

        List<PaydayCycle> window = cycleCalculator.recentCycles(targetCycle.startDate(), clampedMonths, settings);
        List<MonthlyTrend> trends = new ArrayList<>(window.size());

        long totalIncomePeriod = 0L;
        long totalEssentialPeriod = 0L;
        long totalWantsPeriod = 0L;
        long totalFeesPeriod = 0L;
        long totalActualSavedPeriod = 0L;
        long smallSwipesTotal = 0L;
        int smallSwipesCount = 0;
        long recurringTotalWindow = 0L;
        int cyclesWithData = 0;

        // Deduplicated case-insensitively by canonical merchant name so branches never double-appear
        Map<String, MerchantAgg> impulseMerchants = new HashMap<>();
        Map<Long, Category> periodCatById = new HashMap<>();
        Map<Long, Long> periodTotalByCatId = new HashMap<>();
        Map<Long, Integer> monthsPresentByCatId = new HashMap<>();
        Map<Long, Long> currentCycleByCatId = new HashMap<>();
        for (CategorySpend cs : categoryBreakdown) {
            currentCycleByCatId.put(cs.category().id(), cs.spentCents());
        }

        for (PaydayCycle c : window) {
            List<BankTransaction> txs = budgetService.fetchTransactionsForCycle(c);
            if (!txs.isEmpty()) {
                cyclesWithData++;
            }

            long allowanceIncome = 0L;
            long extraIncome = 0L;
            long essential = 0L;
            long wants = 0L;
            long fees = 0L;
            long outSave = 0L;
            long inSave = 0L;
            Set<Long> seenCatsThisCycle = new HashSet<>();

            for (BankTransaction tx : txs) {
                SpendingGroup group = tx.getCategory().getSpendingGroup();
                long amt = tx.getAmountCents();

                if (group == SpendingGroup.SAVINGS_TRANSFER) {
                    if (amt < 0) {
                        outSave += Math.abs(amt);
                    } else {
                        inSave += amt;
                    }
                    continue;
                }

                if (group == SpendingGroup.PASS_THROUGH) {
                    continue;
                }

                if (group == SpendingGroup.EXTRA_INCOME && amt > 0) {
                    extraIncome += amt;
                    continue;
                }

                if (group == SpendingGroup.INCOME && amt > 0) {
                    allowanceIncome += amt;
                    continue;
                }

                if (amt < 0 && tx.getCategory().isCountsAsSpending()) {
                    if (tx.isPending() && !settings.isIncludePendingInSafeToSpend()) {
                        continue;
                    }
                    long absAmt = Math.abs(amt);
                    Long catId = tx.getCategory().getId();
                    periodCatById.putIfAbsent(catId, tx.getCategory());
                    periodTotalByCatId.merge(catId, absAmt, Long::sum);
                    seenCatsThisCycle.add(catId);

                    if (tx.isRecurring()) {
                        recurringTotalWindow += absAmt;
                    }
                    if (absAmt < SMALL_SWIPE_THRESHOLD_CENTS && group != SpendingGroup.FEE) {
                        smallSwipesTotal += absAmt;
                        smallSwipesCount++;
                    }
                    if (group == SpendingGroup.ESSENTIAL) {
                        essential += absAmt;
                    } else if (group == SpendingGroup.FEE) {
                        fees += absAmt;
                    } else {
                        wants += absAmt;
                        String cleanMerchant = resolveCleanMerchant(tx);
                        String dedupKey = cleanMerchant.toUpperCase(Locale.ROOT);
                        impulseMerchants.compute(dedupKey, (k, existing) -> {
                            if (existing == null) {
                                return new MerchantAgg(cleanMerchant, absAmt, 1);
                            }
                            existing.add(absAmt);
                            return existing;
                        });
                    }
                }
            }

            for (Long catId : seenCatsThisCycle) {
                monthsPresentByCatId.merge(catId, 1, Integer::sum);
            }

            long netSaved = Math.max(0L, outSave - inSave);
            long totalSpend = essential + wants + fees;
            long cycleTotalFunds = allowanceIncome + extraIncome;
            long net = cycleTotalFunds - totalSpend;

            trends.add(new MonthlyTrend(c.cycleKey(), cycleTotalFunds, essential, wants, fees, netSaved, net));

            totalIncomePeriod += allowanceIncome;
            totalEssentialPeriod += essential;
            totalWantsPeriod += wants;
            totalFeesPeriod += fees;
            totalActualSavedPeriod += netSaved;
        }

        int activeDivisor = Math.max(1, cyclesWithData);
        long avgMonthlyEssential = totalEssentialPeriod / activeDivisor;
        long avgMonthlyDiscretionary = (totalWantsPeriod + totalFeesPeriod) / activeDivisor;
        long totalAvgSpend = avgMonthlyEssential + avgMonthlyDiscretionary;

        List<CategoryAverage> categoryAverages = periodTotalByCatId.entrySet().stream()
                .map(e -> {
                    Long catId = e.getKey();
                    Category cat = periodCatById.get(catId);
                    long periodTotal = e.getValue();
                    long monthlyAvg = periodTotal / activeDivisor;
                    double pct = totalAvgSpend > 0
                            ? Math.round((monthlyAvg * 1000.0) / totalAvgSpend) / 10.0
                            : 0.0;
                    return new CategoryAverage(
                            CategoryDto.from(cat),
                            monthlyAvg,
                            periodTotal,
                            currentCycleByCatId.getOrDefault(catId, 0L),
                            monthsPresentByCatId.getOrDefault(catId, 0),
                            pct,
                            cat.getSpendingGroup() == SpendingGroup.ESSENTIAL);
                })
                .sorted(Comparator.comparingLong(CategoryAverage::monthlyAverageCents).reversed())
                .toList();

        long recurringMonthlyCents = cyclesWithData > 0 ? recurringTotalWindow / cyclesWithData : 0L;
        long recurringAnnualizedCents = recurringMonthlyCents * 12L;

        List<MerchantLeak> topImpulseMerchants = impulseMerchants.values().stream()
                .sorted(Comparator.comparingLong((MerchantAgg m) -> m.totalCents).reversed())
                .limit(5)
                .map(m -> new MerchantLeak(m.displayName, m.displayName, m.totalCents, m.count))
                .toList();

        MoneyLeaks moneyLeaks = new MoneyLeaks(
                totalWantsPeriod,
                totalFeesPeriod,
                smallSwipesTotal,
                smallSwipesCount,
                recurringMonthlyCents,
                recurringAnnualizedCents,
                topImpulseMerchants);

        long periodSurplus = Math.max(0L, totalIncomePeriod - totalEssentialPeriod);
        int savePct = settings.getSavingsIntensity().surplusSavePercent();
        long responsibleTargetPeriod = Math.round(periodSurplus * (savePct / 100.0));
        long missedSavings = Math.max(0L, responsibleTargetPeriod - totalActualSavedPeriod);

        String headline = missedSavings > 0
                ? String.format(
                        "Over %d cycle(s), you spent R%.0f on Wants and R%.0f on bank fees — leaving R%.0f in missed savings.",
                        activeDivisor,
                        totalWantsPeriod / 100.0,
                        totalFeesPeriod / 100.0,
                        missedSavings / 100.0)
                : String.format(
                        "You hit your %s savings target over %d cycle(s) — keep the discipline locked in.",
                        settings.getSavingsIntensity().name(), activeDivisor);

        List<SavingsExample> concreteExamples = buildConcreteExamples(
                topImpulseMerchants, smallSwipesTotal, smallSwipesCount, totalFeesPeriod, activeDivisor);

        StingReport stingReport = new StingReport(
                totalIncomePeriod,
                totalWantsPeriod,
                totalFeesPeriod,
                totalActualSavedPeriod,
                responsibleTargetPeriod,
                missedSavings,
                headline,
                concreteExamples);

        LocalDate windowStart = window.isEmpty() ? targetCycle.startDate() : window.getFirst().startDate();
        LocalDate windowEnd = window.isEmpty() ? targetCycle.endDateInclusive() : window.getLast().endDateInclusive();

        return new AnalyticsSummaryResponse(
                targetCycle.cycleKey(),
                windowStart,
                windowEnd,
                clampedMonths,
                cyclesWithData,
                avgMonthlyEssential,
                avgMonthlyDiscretionary,
                categoryBreakdown,
                categoryAverages,
                trends,
                moneyLeaks,
                stingReport);
    }

    private List<SavingsExample> buildConcreteExamples(
            List<MerchantLeak> topMerchants,
            long smallSwipesTotal,
            int smallSwipesCount,
            long totalFeesPeriod,
            int activeDivisor) {
        List<SavingsExample> examples = new ArrayList<>();

        // 1. Concrete habit trade-off from #1 Wants merchant (e.g. "Skip 1 KFC order a week")
        for (MerchantLeak m : topMerchants) {
            if (examples.size() >= 2) {
                break;
            }
            if (m.swipeCount() < 2 || m.totalSpentCents() <= 0) {
                continue;
            }
            long avgOrder = m.totalSpentCents() / m.swipeCount();
            double ordersPerMonth = m.swipeCount() * 1.0 / activeDivisor;
            long monthlySpend = m.totalSpentCents() / activeDivisor;
            if (avgOrder < 2_000L || monthlySpend < 4_000L) {
                continue;
            }
            if (ordersPerMonth >= 3.0) {
                long monthlySaved = Math.min(monthlySpend, avgOrder * 4L);
                examples.add(new SavingsExample(
                        String.format("Skip 1 %s visit a week", m.merchant()),
                        monthlySaved,
                        monthlySaved * 12L,
                        String.format("Avg R%.0f per order · %.1fx/mo", avgOrder / 100.0, ordersPerMonth)));
            } else {
                long monthlySaved = Math.min(monthlySpend, avgOrder);
                examples.add(new SavingsExample(
                        String.format("Skip 1 %s order a month", m.merchant()),
                        monthlySaved,
                        monthlySaved * 12L,
                        String.format("Avg R%.0f per order · %d orders total", avgOrder / 100.0, m.swipeCount())));
            }
        }

        // 2. Small swipes under R50
        long monthlySmallSwipes = smallSwipesTotal / activeDivisor;
        if (smallSwipesCount >= 4 && monthlySmallSwipes >= 5_000L && examples.size() < 3) {
            long halfSaved = monthlySmallSwipes / 2L;
            examples.add(new SavingsExample(
                    "Cut half of your under-R50 swipes",
                    halfSaved,
                    halfSaved * 12L,
                    String.format("%d small buys averaging R%.0f/mo", smallSwipesCount, monthlySmallSwipes / 100.0)));
        }

        // 3. Avoidable bank fees
        long monthlyFees = totalFeesPeriod / activeDivisor;
        if (monthlyFees >= 500L && examples.size() < 3) {
            examples.add(new SavingsExample(
                    "Eliminate bank & failed-debit fees",
                    monthlyFees,
                    monthlyFees * 12L,
                    "Leave R100 buffer on card for subscriptions"));
        }

        return examples;
    }

    private List<CategorySpend> computeCategoryBreakdown(List<BankTransaction> txs, BudgetSettings settings) {
        Map<Long, Category> catById = new HashMap<>();
        Map<Long, Long> sumById = new HashMap<>();
        Map<Long, Integer> countById = new HashMap<>();
        long grandTotal = 0L;

        for (BankTransaction tx : txs) {
            if (tx.getAmountCents() >= 0 || !tx.getCategory().isCountsAsSpending()) {
                continue;
            }
            if (tx.isPending() && !settings.isIncludePendingInSafeToSpend()) {
                continue;
            }
            long absAmt = Math.abs(tx.getAmountCents());
            Long catId = tx.getCategory().getId();
            catById.putIfAbsent(catId, tx.getCategory());
            sumById.merge(catId, absAmt, Long::sum);
            countById.merge(catId, 1, Integer::sum);
            grandTotal += absAmt;
        }

        final long denom = grandTotal;
        return sumById.entrySet().stream()
                .map(e -> {
                    long spent = e.getValue();
                    double pct = denom > 0 ? Math.round((spent * 1000.0) / denom) / 10.0 : 0.0;
                    return new CategorySpend(
                            CategoryDto.from(catById.get(e.getKey())),
                            spent,
                            countById.get(e.getKey()),
                            pct);
                })
                .sorted(Comparator.comparingLong(CategorySpend::spentCents).reversed())
                .toList();
    }

    private String resolveCleanMerchant(BankTransaction tx) {
        if (tx.getDisplayName() != null && !tx.getDisplayName().isBlank()) {
            return tx.getDisplayName().trim();
        }
        return MerchantNameCleaner.clean(tx.getDescription(), tx.getOriginalDescription());
    }

    private static final class MerchantAgg {
        final String displayName;
        long totalCents;
        int count;

        MerchantAgg(String displayName, long totalCents, int count) {
            this.displayName = displayName;
            this.totalCents = totalCents;
            this.count = count;
        }

        void add(long cents) {
            this.totalCents += cents;
            this.count += 1;
        }
    }
}
