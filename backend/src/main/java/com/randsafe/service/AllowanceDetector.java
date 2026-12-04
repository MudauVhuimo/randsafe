package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.BudgetSettings;
import com.randsafe.domain.Category;
import com.randsafe.domain.CategoryRule;
import com.randsafe.domain.EntryType;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.BudgetSettingsRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CategoryRuleRepository;
import com.randsafe.service.PaydayCycleCalculator.PaydayCycle;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Separates true recurring payday Allowance / Salary deposits from ad-hoc incoming transfers
 * (friend repayments, earmarked bag/item money, bank interest, one-off EFTs) so budget income
 * never gets inflated.
 */
@Service
public class AllowanceDetector {

    private static final long MIN_ALLOWANCE_CENTS = 50_000L; // R500 minimum for recurring allowance pattern
    private static final int PAYDAY_AFTER_WINDOW_DAYS = 6;
    private static final int PAYDAY_BEFORE_WINDOW_DAYS = 4;

    private static final List<String> EXPLICIT_ALLOWANCE_KEYWORDS = List.of(
            "ALLOWANCE",
            "SALARY",
            "NSFAS",
            "BURSARY",
            "STIPEND",
            "WAGES",
            "PAYROLL");

    private static final List<String> BANK_INTEREST_KEYWORDS = List.of(
            "INTEREST RECEIVED",
            "CREDIT INTEREST",
            "CAPITALISED INTEREST",
            "SAVINGS INTEREST");

    private static final Pattern REF_DIGITS = Pattern.compile("\\b\\d{3,}\\b");
    private static final Pattern DATE_TOKEN = Pattern.compile("\\b\\d{4}[-/]\\d{2}([-/]\\d{2})?\\b");
    private static final Pattern MONTH_NAMES = Pattern.compile(
            "\\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC|JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\\b",
            Pattern.CASE_INSENSITIVE);

    private final BankTransactionRepository txRepo;
    private final CategoryRepository categoryRepo;
    private final CategoryRuleRepository ruleRepo;
    private final BudgetSettingsRepository settingsRepo;
    private final PaydayCycleCalculator cycleCalculator;
    private final CategorisationService categorisationService;

    public AllowanceDetector(
            BankTransactionRepository txRepo,
            CategoryRepository categoryRepo,
            CategoryRuleRepository ruleRepo,
            BudgetSettingsRepository settingsRepo,
            PaydayCycleCalculator cycleCalculator,
            CategorisationService categorisationService) {
        this.txRepo = txRepo;
        this.categoryRepo = categoryRepo;
        this.ruleRepo = ruleRepo;
        this.settingsRepo = settingsRepo;
        this.cycleCalculator = cycleCalculator;
        this.categorisationService = categorisationService;
    }

    @Transactional
    public int detectAndClassifyIncome() {
        Category allowanceCat = categoryRepo.findBySlug("income-allowance").orElse(null);
        Category otherInCat = categoryRepo.findBySlug("reimbursements").orElse(null);
        if (allowanceCat == null || otherInCat == null) {
            return 0;
        }

        BudgetSettings settings = settingsRepo.findById(BudgetSettings.SINGLETON_ID).orElse(null);
        if (settings == null) {
            return 0;
        }

        List<CategoryRule> activeRules = ruleRepo.findByActiveTrueOrderByPriorityAscIdAsc();
        List<BankTransaction> allIncome = txRepo.findAll().stream()
                .filter(tx -> tx.getEntryType() == EntryType.INCOME && tx.getAmountCents() > 0)
                .toList();

        if (allIncome.isEmpty()) {
            return 0;
        }

        // Only evaluate deposits that aren't user-locked or explicitly matched by a custom income rule
        List<BankTransaction> unlockedIncome = allIncome.stream()
                .filter(tx -> !tx.isCategoryLocked() && !categorisationService.matchesAnyIncomeRule(tx, activeRules))
                .toList();

        if (unlockedIncome.isEmpty()) {
            return 0;
        }

        // Count distinct months across all non-interest incoming deposits
        Set<YearMonth> allIncomeMonths = new HashSet<>();
        for (BankTransaction tx : allIncome) {
            if (!isBankInterest(tx)) {
                allIncomeMonths.add(YearMonth.from(tx.getTransactionAt()));
            }
        }

        Set<UUID> allowanceIds = allIncomeMonths.size() >= 2
                ? classifyMultiMonth(allIncome, settings)
                : classifySingleMonth(allIncome, settings);

        int updated = 0;
        for (BankTransaction tx : unlockedIncome) {
            Category target = allowanceIds.contains(tx.getId()) ? allowanceCat : otherInCat;
            if (!target.getId().equals(tx.getCategory().getId())) {
                tx.setCategory(target, false);
                txRepo.save(tx);
                updated++;
            }
        }
        return updated;
    }

    private Set<UUID> classifyMultiMonth(List<BankTransaction> allIncome, BudgetSettings settings) {
        Set<UUID> allowanceIds = new HashSet<>();
        Set<YearMonth> distinctAllMonths = new HashSet<>();
        Map<String, List<BankTransaction>> bySender = new HashMap<>();
        Map<String, List<BankTransaction>> nearPaydayByCycle = new HashMap<>();

        for (BankTransaction tx : allIncome) {
            if (isBankInterest(tx)) {
                continue;
            }
            YearMonth ym = YearMonth.from(tx.getTransactionAt());
            distinctAllMonths.add(ym);

            if (hasExplicitAllowanceKeyword(tx)) {
                allowanceIds.add(tx.getId());
            }

            String sender = normalizeSenderKey(tx);
            if (!sender.isEmpty()) {
                bySender.computeIfAbsent(sender, k -> new ArrayList<>()).add(tx);
            }

            LocalDate txDate = tx.getTransactionAt().toLocalDate();
            if (isNearPayday(txDate, settings) && tx.getAmountCents() >= MIN_ALLOWANCE_CENTS) {
                String cycleKey = effectiveAllowanceCycleKey(txDate, settings);
                nearPaydayByCycle.computeIfAbsent(cycleKey, k -> new ArrayList<>()).add(tx);
            }
        }

        int minMonthsRequired = distinctAllMonths.size() >= 6 ? 3 : 2;

        // 1. Identify recurring allowance senders & their median payday deposit size
        Map<String, Long> recurringSenderMedians = new HashMap<>();
        for (Map.Entry<String, List<BankTransaction>> entry : bySender.entrySet()) {
            List<BankTransaction> group = entry.getValue();
            List<BankTransaction> substantial = group.stream()
                    .filter(tx -> tx.getAmountCents() >= MIN_ALLOWANCE_CENTS)
                    .toList();
            if (substantial.isEmpty()) {
                continue;
            }

            Set<YearMonth> senderMonths = new HashSet<>();
            List<Long> nearPaydayAmounts = new ArrayList<>();
            List<Long> allSubstantialAmounts = new ArrayList<>();

            for (BankTransaction tx : substantial) {
                senderMonths.add(YearMonth.from(tx.getTransactionAt()));
                allSubstantialAmounts.add(tx.getAmountCents());
                if (isNearPayday(tx.getTransactionAt().toLocalDate(), settings)) {
                    nearPaydayAmounts.add(tx.getAmountCents());
                }
            }

            if (senderMonths.size() < minMonthsRequired) {
                continue;
            }

            double nearRatio = nearPaydayAmounts.size() * 1.0 / substantial.size();
            boolean consistentMonthlyCadence = substantial.size() <= senderMonths.size() * 2
                    && isConsistentAmounts(allSubstantialAmounts);

            if (nearRatio >= 0.45 || (senderMonths.size() >= 3 && consistentMonthlyCadence)) {
                // Prefer the median of near-payday deposits (or top deposit per month) so small mid-month transfers
                // from the same parent (e.g. R500 bag money) never drag down the true ~R2000 allowance baseline.
                List<Long> baselinePool = nearPaydayAmounts.size() >= minMonthsRequired
                        ? nearPaydayAmounts
                        : maxPerMonthAmounts(substantial);
                long median = computeMedian(baselinePool);
                if (median >= MIN_ALLOWANCE_CENTS) {
                    recurringSenderMedians.put(entry.getKey(), median);
                }
            }
        }

        if (!recurringSenderMedians.isEmpty()) {
            // Pass A: Near-payday allowance-sized deposits from recurring senders
            Set<String> coveredCyclesBySender = new HashSet<>();
            for (BankTransaction tx : allIncome) {
                if (isBankInterest(tx)) {
                    continue;
                }
                String sender = normalizeSenderKey(tx);
                Long median = recurringSenderMedians.get(sender);
                if (median == null) {
                    continue;
                }
                if (isAllowanceSized(tx.getAmountCents(), median)
                        && isNearPayday(tx.getTransactionAt().toLocalDate(), settings)) {
                    allowanceIds.add(tx.getId());
                    String cycleKey = effectiveAllowanceCycleKey(tx.getTransactionAt().toLocalDate(), settings);
                    coveredCyclesBySender.add(sender + "::" + cycleKey);
                }
            }

            // Pass B: Early/late payday deposits (e.g. December early pay on the 15th) for cycles not yet covered
            List<BankTransaction> sortedDesc = allIncome.stream()
                    .filter(tx -> !isBankInterest(tx) && !allowanceIds.contains(tx.getId()))
                    .sorted(Comparator.comparingLong(BankTransaction::getAmountCents).reversed())
                    .toList();

            for (BankTransaction tx : sortedDesc) {
                String sender = normalizeSenderKey(tx);
                Long median = recurringSenderMedians.get(sender);
                if (median == null) {
                    continue;
                }
                String cycleKey = effectiveAllowanceCycleKey(tx.getTransactionAt().toLocalDate(), settings);
                String key = sender + "::" + cycleKey;
                if (!coveredCyclesBySender.contains(key) && isAllowanceSized(tx.getAmountCents(), median)) {
                    allowanceIds.add(tx.getId());
                    coveredCyclesBySender.add(key);
                }
            }
            return allowanceIds;
        }

        // 2. Fallback when sender descriptions vary each month (e.g. generic Cash Deposit / changing EFT refs):
        //    look for recurring payday-aligned deposits of consistent allowance size across cycles.
        if (nearPaydayByCycle.size() >= minMonthsRequired) {
            List<Long> topPerCycle = nearPaydayByCycle.values().stream()
                    .map(list -> list.stream().mapToLong(BankTransaction::getAmountCents).max().orElse(0L))
                    .toList();
            long paydayMedian = computeMedian(topPerCycle);

            if (paydayMedian >= MIN_ALLOWANCE_CENTS) {
                Set<String> coveredCycles = new HashSet<>();
                for (Map.Entry<String, List<BankTransaction>> e : nearPaydayByCycle.entrySet()) {
                    e.getValue().stream()
                            .filter(tx -> isAllowanceSized(tx.getAmountCents(), paydayMedian))
                            .max(Comparator.comparingLong(BankTransaction::getAmountCents))
                            .ifPresent(best -> {
                                allowanceIds.add(best.getId());
                                coveredCycles.add(e.getKey());
                            });
                }
                // Catch early/late allowance in an uncovered month if exact allowance-sized
                Map<YearMonth, List<BankTransaction>> byMonth = new HashMap<>();
                for (BankTransaction tx : allIncome) {
                    if (!isBankInterest(tx)) {
                        byMonth.computeIfAbsent(YearMonth.from(tx.getTransactionAt()), k -> new ArrayList<>()).add(tx);
                    }
                }
                for (List<BankTransaction> monthTxs : byMonth.values()) {
                    boolean monthHasAllowance = monthTxs.stream().anyMatch(tx -> allowanceIds.contains(tx.getId()));
                    if (!monthHasAllowance) {
                        monthTxs.stream()
                                .filter(tx -> isAllowanceSized(tx.getAmountCents(), paydayMedian))
                                .max(Comparator.comparingLong(BankTransaction::getAmountCents))
                                .ifPresent(best -> allowanceIds.add(best.getId()));
                    }
                }
                return allowanceIds;
            }
        }

        // 3. Final fallback for unusual multi-month statements without a repeating sender or payday alignment:
        //    pick the single largest substantial deposit per cycle (only if >= R500) rather than summing every transfer.
        Map<String, List<BankTransaction>> byCycle = new HashMap<>();
        for (BankTransaction tx : allIncome) {
            if (!isBankInterest(tx)) {
                String cycleKey = effectiveAllowanceCycleKey(tx.getTransactionAt().toLocalDate(), settings);
                byCycle.computeIfAbsent(cycleKey, k -> new ArrayList<>()).add(tx);
            }
        }
        for (List<BankTransaction> cycleTxs : byCycle.values()) {
            boolean hasExplicit = cycleTxs.stream().anyMatch(tx -> allowanceIds.contains(tx.getId()));
            if (!hasExplicit) {
                cycleTxs.stream()
                        .filter(tx -> tx.getAmountCents() >= MIN_ALLOWANCE_CENTS)
                        .max(Comparator.comparingLong(BankTransaction::getAmountCents))
                        .ifPresent(best -> allowanceIds.add(best.getId()));
            }
        }
        return allowanceIds;
    }

    private Set<UUID> classifySingleMonth(List<BankTransaction> allIncome, BudgetSettings settings) {
        Set<UUID> allowanceIds = new HashSet<>();
        List<BankTransaction> nonInterest = new ArrayList<>();

        for (BankTransaction tx : allIncome) {
            if (isBankInterest(tx)) {
                continue;
            }
            nonInterest.add(tx);
            if (hasExplicitAllowanceKeyword(tx)) {
                allowanceIds.add(tx.getId());
            }
        }

        // If explicit keyword deposits exist (e.g. "Student Allowance"), leave other small transfers as Other Money In
        if (!allowanceIds.isEmpty()) {
            return allowanceIds;
        }

        // Otherwise pick the largest near-payday deposit, or largest substantial deposit >= R500
        nonInterest.stream()
                .filter(tx -> isNearPayday(tx.getTransactionAt().toLocalDate(), settings)
                        && tx.getAmountCents() >= MIN_ALLOWANCE_CENTS)
                .max(Comparator.comparingLong(BankTransaction::getAmountCents))
                .or(() -> nonInterest.stream()
                        .filter(tx -> tx.getAmountCents() >= MIN_ALLOWANCE_CENTS)
                        .max(Comparator.comparingLong(BankTransaction::getAmountCents)))
                .ifPresent(best -> allowanceIds.add(best.getId()));

        return allowanceIds;
    }

    private boolean isAllowanceSized(long amountCents, long medianCents) {
        long minBound = Math.max(MIN_ALLOWANCE_CENTS, Math.round(medianCents * 0.65));
        long maxBound = Math.round(medianCents * 1.75);
        return amountCents >= minBound && amountCents <= maxBound;
    }

    private boolean isNearPayday(LocalDate date, BudgetSettings settings) {
        PaydayCycle cycle = cycleCalculator.cycleForDate(date, settings);
        long daysSinceStart = ChronoUnit.DAYS.between(cycle.startDate(), date);
        long daysUntilNext = ChronoUnit.DAYS.between(date, cycle.nextPayday());
        return daysSinceStart <= PAYDAY_AFTER_WINDOW_DAYS || daysUntilNext <= PAYDAY_BEFORE_WINDOW_DAYS;
    }

    private String effectiveAllowanceCycleKey(LocalDate date, BudgetSettings settings) {
        PaydayCycle cycle = cycleCalculator.cycleForDate(date, settings);
        long daysUntilNext = ChronoUnit.DAYS.between(date, cycle.nextPayday());
        if (daysUntilNext <= PAYDAY_BEFORE_WINDOW_DAYS) {
            return cycleCalculator.cycleForDate(cycle.nextPayday(), settings).cycleKey();
        }
        return cycle.cycleKey();
    }

    private boolean hasExplicitAllowanceKeyword(BankTransaction tx) {
        String combined = ((tx.getDescription() == null ? "" : tx.getDescription())
                + " " + (tx.getOriginalDescription() == null ? "" : tx.getOriginalDescription())
                + " " + (tx.getBankCategory() == null ? "" : tx.getBankCategory()))
                .toUpperCase(Locale.ROOT);
        for (String kw : EXPLICIT_ALLOWANCE_KEYWORDS) {
            if (combined.contains(kw)) {
                return true;
            }
        }
        return false;
    }

    private boolean isBankInterest(BankTransaction tx) {
        if ("Interest".equalsIgnoreCase(tx.getBankCategory())) {
            return true;
        }
        String combined = ((tx.getDescription() == null ? "" : tx.getDescription())
                + " " + (tx.getOriginalDescription() == null ? "" : tx.getOriginalDescription()))
                .toUpperCase(Locale.ROOT);
        for (String kw : BANK_INTEREST_KEYWORDS) {
            if (combined.contains(kw)) {
                return true;
            }
        }
        return false;
    }

    private List<Long> maxPerMonthAmounts(List<BankTransaction> txs) {
        Map<YearMonth, Long> maxByMonth = new HashMap<>();
        for (BankTransaction tx : txs) {
            maxByMonth.merge(YearMonth.from(tx.getTransactionAt()), tx.getAmountCents(), Math::max);
        }
        return new ArrayList<>(maxByMonth.values());
    }

    private boolean isConsistentAmounts(List<Long> amounts) {
        if (amounts.size() < 2) {
            return false;
        }
        long median = computeMedian(amounts);
        long withinBand = amounts.stream()
                .filter(a -> Math.abs(a - median) <= Math.round(median * 0.35))
                .count();
        return (withinBand * 1.0 / amounts.size()) >= 0.60;
    }

    private long computeMedian(List<Long> values) {
        if (values.isEmpty()) {
            return 0L;
        }
        List<Long> sorted = new ArrayList<>(values);
        sorted.sort(Long::compareTo);
        return sorted.get(sorted.size() / 2);
    }

    static String normalizeSenderKey(BankTransaction tx) {
        String raw = tx.getDescription() != null && !tx.getDescription().isBlank()
                ? tx.getDescription()
                : (tx.getOriginalDescription() == null ? "" : tx.getOriginalDescription());
        String s = AiCategorisationService.sanitizeMerchant(raw);
        s = DATE_TOKEN.matcher(s).replaceAll("");
        s = REF_DIGITS.matcher(s).replaceAll("");
        s = MONTH_NAMES.matcher(s).replaceAll("");
        return s.replaceAll("[^A-Za-z ]", " ").replaceAll("\\s+", " ").trim().toUpperCase(Locale.ROOT);
    }
}
