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
import com.randsafe.web.dto.AnalyticsSummaryResponse.StingReport;
import com.randsafe.web.dto.CategoryDto;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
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

        Map<String, long[]> impulseMerchants = new HashMap<>(); // merchant -> [totalCents, count]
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

            long income = 0L;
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

                if (group == SpendingGroup.INCOME && amt > 0) {
                    income += amt;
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
                        String merchant = normalizeMerchant(tx.getDescription());
                        impulseMerchants.computeIfAbsent(merchant, k -> new long[2]);
                        impulseMerchants.get(merchant)[0] += absAmt;
                        impulseMerchants.get(merchant)[1] += 1;
                    }
                }
            }

            for (Long catId : seenCatsThisCycle) {
                monthsPresentByCatId.merge(catId, 1, Integer::sum);
            }

            long netSaved = Math.max(0L, outSave - inSave);
            long totalSpend = essential + wants + fees;
            long net = income - totalSpend;

            trends.add(new MonthlyTrend(c.cycleKey(), income, essential, wants, fees, netSaved, net));

            totalIncomePeriod += income;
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

        List<MerchantLeak> topImpulseMerchants = impulseMerchants.entrySet().stream()
                .map(e -> new MerchantLeak(e.getKey(), e.getValue()[0], (int) e.getValue()[1]))
                .sorted(Comparator.comparingLong(MerchantLeak::totalSpentCents).reversed())
                .limit(5)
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

        StingReport stingReport = new StingReport(
                totalIncomePeriod,
                totalWantsPeriod,
                totalFeesPeriod,
                totalActualSavedPeriod,
                responsibleTargetPeriod,
                missedSavings,
                headline);

        return new AnalyticsSummaryResponse(
                targetCycle.cycleKey(),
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

    private String normalizeMerchant(String description) {
        if (description == null || description.isBlank()) {
            return "Unknown";
        }
        String cleaned = description
                .replaceAll("^\\(Pending\\)\\s*", "")
                .replaceAll("\\s*\\(Card \\d+\\)$", "")
                .trim();
        return cleaned.isEmpty() ? description.trim() : cleaned;
    }
}
