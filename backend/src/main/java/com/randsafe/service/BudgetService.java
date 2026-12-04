package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.BudgetEnvelope;
import com.randsafe.domain.BudgetSettings;
import com.randsafe.domain.Category;
import com.randsafe.domain.SpendingGroup;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.BudgetEnvelopeRepository;
import com.randsafe.repository.BudgetSettingsRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CoachInsightCacheRepository;
import com.randsafe.service.BalanceCalculator.BalanceSnapshot;
import com.randsafe.service.PaydayCycleCalculator.PaydayCycle;
import com.randsafe.web.dto.BudgetEnvelopeDto;
import com.randsafe.web.dto.BudgetSettingsDto;
import com.randsafe.web.dto.CategoryDto;
import com.randsafe.web.dto.SafeToSpendResponse;
import com.randsafe.web.dto.SafeToSpendResponse.DepositItem;
import com.randsafe.web.dto.SafeToSpendResponse.EnvelopeProgress;
import com.randsafe.web.dto.SafeToSpendResponse.PaydayActionPlan;
import com.randsafe.web.dto.SafeToSpendResponse.SubscriptionScheduleItem;
import com.randsafe.web.dto.UpdateBudgetSettingsRequest;
import com.randsafe.web.dto.UpsertEnvelopeRequest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BudgetService {

    private static final long DEFAULT_CARD_BUFFER_CENTS = 10_000L; // R100 buffer to prevent R2 Insf. Funds fees

    private final BudgetSettingsRepository settingsRepo;
    private final BudgetEnvelopeRepository envelopeRepo;
    private final CategoryRepository categoryRepo;
    private final BankTransactionRepository txRepo;
    private final CoachInsightCacheRepository coachCacheRepo;
    private final PaydayCycleCalculator cycleCalculator;
    private final BalanceCalculator balanceCalculator;

    public BudgetService(
            BudgetSettingsRepository settingsRepo,
            BudgetEnvelopeRepository envelopeRepo,
            CategoryRepository categoryRepo,
            BankTransactionRepository txRepo,
            CoachInsightCacheRepository coachCacheRepo,
            PaydayCycleCalculator cycleCalculator,
            BalanceCalculator balanceCalculator) {
        this.settingsRepo = settingsRepo;
        this.envelopeRepo = envelopeRepo;
        this.categoryRepo = categoryRepo;
        this.txRepo = txRepo;
        this.coachCacheRepo = coachCacheRepo;
        this.cycleCalculator = cycleCalculator;
        this.balanceCalculator = balanceCalculator;
    }

    @Transactional(readOnly = true)
    public BudgetSettings loadSettingsEntity() {
        return settingsRepo.findById(BudgetSettings.SINGLETON_ID)
                .orElseThrow(() -> new IllegalStateException("Default budget_settings row missing"));
    }

    @Transactional(readOnly = true)
    public BudgetSettingsDto getSettings() {
        return BudgetSettingsDto.from(loadSettingsEntity());
    }

    @Transactional
    public BudgetSettingsDto updateSettings(UpdateBudgetSettingsRequest req) {
        BudgetSettings settings = loadSettingsEntity();
        settings.update(
                req.cycleStartDay(),
                req.adjustWeekendToPreviousFriday(),
                req.savingsIntensity(),
                req.includePendingInSafeToSpend());
        coachCacheRepo.deleteAll();
        return BudgetSettingsDto.from(settingsRepo.save(settings));
    }

    @Transactional(readOnly = true)
    public List<BudgetEnvelopeDto> listEnvelopes(String cycleKey) {
        BudgetSettings settings = loadSettingsEntity();
        String key = resolveCycle(cycleKey, LocalDate.now(), settings).cycleKey();
        return envelopeRepo.findByCycleKeyOrderByIdAsc(key).stream()
                .map(BudgetEnvelopeDto::from)
                .toList();
    }

    @Transactional
    public BudgetEnvelopeDto upsertEnvelope(UpsertEnvelopeRequest req) {
        YearMonth.parse(req.cycleKey().trim()); // validate YYYY-MM format
        Category cat = categoryRepo.findById(req.categoryId())
                .orElseThrow(() -> new NoSuchElementException("Category not found: " + req.categoryId()));

        BudgetEnvelope env = envelopeRepo
                .findByCategoryIdAndCycleKey(cat.getId(), req.cycleKey().trim())
                .map(existing -> {
                    existing.update(req.limitCents(), req.alertThresholdPct());
                    return existing;
                })
                .orElseGet(() -> new BudgetEnvelope(
                        cat, req.cycleKey().trim(), req.limitCents(), req.alertThresholdPct()));

        return BudgetEnvelopeDto.from(envelopeRepo.save(env));
    }

    @Transactional
    public void deleteEnvelope(Long id) {
        if (!envelopeRepo.existsById(id)) {
            throw new NoSuchElementException("Envelope not found: " + id);
        }
        envelopeRepo.deleteById(id);
    }

    @Transactional(readOnly = true)
    public SafeToSpendResponse computeSafeToSpend(String optionalCycleKey, LocalDate today) {
        BudgetSettings settings = loadSettingsEntity();
        PaydayCycle cycle = resolveCycle(optionalCycleKey, today, settings);

        List<BankTransaction> cycleTxs = fetchTransactionsForCycle(cycle);

        long incomeCents = 0L;
        long extraIncomeCents = 0L;
        long excludedDepositsCents = 0L;
        long essentialSpentCents = 0L;
        long wantsSpentCents = 0L;
        long feesSpentCents = 0L;
        long pendingSpentCents = 0L;
        long outboundSavingsCents = 0L;
        long inboundSavingsCents = 0L;
        Map<Long, Long> spentByCategoryId = new HashMap<>();
        List<DepositItem> cycleDeposits = new ArrayList<>();

        for (BankTransaction tx : cycleTxs) {
            SpendingGroup group = tx.getCategory().getSpendingGroup();
            long amt = tx.getAmountCents();
            String cleanName = tx.getDisplayName() != null && !tx.getDisplayName().isBlank()
                    ? tx.getDisplayName()
                    : MerchantNameCleaner.clean(tx.getDescription(), tx.getOriginalDescription());

            if (group == SpendingGroup.SAVINGS_TRANSFER) {
                if (amt < 0) {
                    outboundSavingsCents += Math.abs(amt);
                } else {
                    inboundSavingsCents += amt;
                }
                continue;
            }

            if (group == SpendingGroup.PASS_THROUGH) {
                if (amt > 0) {
                    excludedDepositsCents += amt;
                    cycleDeposits.add(new DepositItem(
                            tx.getId(),
                            tx.getTransactionAt(),
                            cleanName,
                            tx.getDescription(),
                            tx.getOriginalDescription(),
                            amt,
                            false,
                            "EXCLUDED",
                            CategoryDto.from(tx.getCategory())));
                }
                continue;
            }

            if (group == SpendingGroup.EXTRA_INCOME && amt > 0) {
                extraIncomeCents += amt;
                cycleDeposits.add(new DepositItem(
                        tx.getId(),
                        tx.getTransactionAt(),
                        cleanName,
                        tx.getDescription(),
                        tx.getOriginalDescription(),
                        amt,
                        false,
                        "EXTRA",
                        CategoryDto.from(tx.getCategory())));
                continue;
            }

            if (group == SpendingGroup.INCOME && amt > 0) {
                incomeCents += amt;
                cycleDeposits.add(new DepositItem(
                        tx.getId(),
                        tx.getTransactionAt(),
                        cleanName,
                        tx.getDescription(),
                        tx.getOriginalDescription(),
                        amt,
                        true,
                        "ALLOWANCE",
                        CategoryDto.from(tx.getCategory())));
                continue;
            }

            if (amt < 0 && tx.getCategory().isCountsAsSpending()) {
                long absAmt = Math.abs(amt);
                if (tx.isPending()) {
                    pendingSpentCents += absAmt;
                    if (!settings.isIncludePendingInSafeToSpend()) {
                        continue;
                    }
                }
                if (group == SpendingGroup.ESSENTIAL) {
                    essentialSpentCents += absAmt;
                } else if (group == SpendingGroup.FEE) {
                    feesSpentCents += absAmt;
                } else {
                    wantsSpentCents += absAmt;
                }
                spentByCategoryId.merge(tx.getCategory().getId(), absAmt, Long::sum);
            }
        }

        long totalSpentCents = essentialSpentCents + wantsSpentCents + feesSpentCents;
        long actualSavedCents = Math.max(0L, outboundSavingsCents - inboundSavingsCents);

        // Rolling essential baseline from up to 3 prior completed cycles (falls back to current essentials or 40% income)
        long rollingEssentialBaselineCents = computeRollingEssentialBaseline(
                cycle, settings, essentialSpentCents, incomeCents);

        // Non-cheatable auto-derived save target stays anchored to base monthly allowance;
        // Extra Money (top-ups) adds 100% directly to spendable budget so spending it never falsely flags Over Budget.
        long saveableSurplusCents = Math.max(0L, incomeCents - rollingEssentialBaselineCents);
        int savePct = settings.getSavingsIntensity().surplusSavePercent();
        long autoSaveTargetCents = Math.round(saveableSurplusCents * (savePct / 100.0));

        long spendablePoolCents = Math.max(0L, incomeCents - autoSaveTargetCents) + extraIncomeCents;
        long remainingBudgetCents = spendablePoolCents - totalSpentCents;

        long daysRemaining = cycle.daysRemaining(today);
        long safeToSpendPerDayCents = daysRemaining > 0
                ? Math.max(0L, remainingBudgetCents / daysRemaining)
                : Math.max(0L, remainingBudgetCents);

        List<SubscriptionScheduleItem> upcomingSubscriptions =
                buildSubscriptionSchedule(cycle, settings, cycleTxs, today);
        long remainingSubscriptionsDueCents = upcomingSubscriptions.stream()
                .filter(s -> !s.paidThisCycle())
                .mapToLong(SubscriptionScheduleItem::expectedAmountCents)
                .sum();
        long scheduledMonthlySubsCents = upcomingSubscriptions.stream()
                .mapToLong(SubscriptionScheduleItem::expectedAmountCents)
                .sum();

        PaydayActionPlan paydayPlan = buildPaydayPlan(
                incomeCents, autoSaveTargetCents, scheduledMonthlySubsCents);

        List<EnvelopeProgress> envelopes = envelopeRepo.findByCycleKeyOrderByIdAsc(cycle.cycleKey()).stream()
                .map(env -> toEnvelopeProgress(env, spentByCategoryId.getOrDefault(env.getCategory().getId(), 0L)))
                .toList();

        BalanceSnapshot balance = balanceCalculator.compute(txRepo);

        return new SafeToSpendResponse(
                cycle.cycleKey(),
                cycle.startDate(),
                cycle.endDateInclusive(),
                cycle.nextPayday(),
                cycle.totalDays(),
                cycle.daysElapsed(today),
                daysRemaining,
                balance.settledBalanceCents(),
                balance.availableBalanceCents(),
                incomeCents,
                extraIncomeCents,
                excludedDepositsCents,
                rollingEssentialBaselineCents,
                saveableSurplusCents,
                settings.getSavingsIntensity(),
                savePct,
                autoSaveTargetCents,
                actualSavedCents,
                totalSpentCents,
                essentialSpentCents,
                wantsSpentCents,
                feesSpentCents,
                pendingSpentCents,
                remainingBudgetCents,
                safeToSpendPerDayCents,
                remainingSubscriptionsDueCents,
                paydayPlan,
                envelopes,
                cycleDeposits,
                upcomingSubscriptions);
    }

    public PaydayCycle resolveCycle(String optionalCycleKey, LocalDate today, BudgetSettings settings) {
        if (optionalCycleKey != null && !optionalCycleKey.isBlank()) {
            return cycleCalculator.cycleForKey(optionalCycleKey, settings);
        }
        return cycleCalculator.cycleForDate(today, settings);
    }

    public List<BankTransaction> fetchTransactionsForCycle(PaydayCycle cycle) {
        LocalDateTime start = cycle.startDate().atStartOfDay();
        LocalDateTime endExclusive = cycle.nextPayday().atStartOfDay();
        return txRepo.findByTransactionAtBetweenOrderByTransactionAtDesc(start, endExclusive);
    }

    private long computeRollingEssentialBaseline(
            PaydayCycle currentCycle, BudgetSettings settings, long currentEssentials, long currentIncome) {
        YearMonth ym = YearMonth.parse(currentCycle.cycleKey());
        long sum = 0L;
        int counted = 0;

        for (int i = 1; i <= 3; i++) {
            PaydayCycle prior = cycleCalculator.cycleForMonth(ym.minusMonths(i), settings);
            List<BankTransaction> priorTxs = fetchTransactionsForCycle(prior);
            if (priorTxs.isEmpty()) {
                continue;
            }
            long priorEssentials = priorTxs.stream()
                    .filter(tx -> tx.getAmountCents() < 0
                            && tx.getCategory().isCountsAsSpending()
                            && tx.getCategory().getSpendingGroup() == SpendingGroup.ESSENTIAL)
                    .mapToLong(tx -> Math.abs(tx.getAmountCents()))
                    .sum();
            if (priorEssentials > 0) {
                sum += priorEssentials;
                counted++;
            }
        }

        if (counted > 0) {
            return sum / counted;
        }
        if (currentEssentials > 0) {
            return currentEssentials;
        }
        return Math.round(currentIncome * 0.40);
    }

    private PaydayActionPlan buildPaydayPlan(
            long incomeCents,
            long autoSaveTargetCents,
            long scheduledSubsCents) {
        long availableAfterSave = Math.max(0L, incomeCents - autoSaveTargetCents);
        long keepOnCardCents = Math.min(availableAfterSave, scheduledSubsCents + DEFAULT_CARD_BUFFER_CENTS);
        long withdrawAsCashCents = Math.max(0L, availableAfterSave - keepOnCardCents);

        String summary = String.format(
                "Lock R%.0f in savings, leave R%.0f on card (subscriptions + R100 buffer), and withdraw R%.0f as cash.",
                autoSaveTargetCents / 100.0, keepOnCardCents / 100.0, withdrawAsCashCents / 100.0);

        return new PaydayActionPlan(
                autoSaveTargetCents,
                keepOnCardCents,
                withdrawAsCashCents,
                scheduledSubsCents,
                DEFAULT_CARD_BUFFER_CENTS,
                summary);
    }

    private List<SubscriptionScheduleItem> buildSubscriptionSchedule(
            PaydayCycle currentCycle,
            BudgetSettings settings,
            List<BankTransaction> currentCycleTxs,
            LocalDate today) {
        // Determine the active 45-day recency anchor:
        // - For past cycles, anchor at cycleEnd
        // - For the live cycle, anchor at the latest imported transaction date (or today if current)
        LocalDate latestTxDate = txRepo.findFirstByOrderByTransactionAtDesc()
                .map(tx -> tx.getTransactionAt().toLocalDate())
                .orElse(today);
        LocalDate activeAnchor;
        if (currentCycle.endDateInclusive().isBefore(today)) {
            activeAnchor = currentCycle.endDateInclusive();
        } else if (latestTxDate.isBefore(today)) {
            activeAnchor = latestTxDate;
        } else {
            activeAnchor = today;
        }
        LocalDate activeCutoff = activeAnchor.minusDays(45);

        Set<String> paidBrands = new HashSet<>();
        for (BankTransaction tx : currentCycleTxs) {
            if (isConfirmedDigitalSubscription(tx)) {
                String canonical = RecurringDetector.canonicalSubscriptionName(
                        tx.getDescription(), tx.getOriginalDescription());
                paidBrands.add(canonical.toUpperCase(Locale.ROOT));
            }
        }

        // Strict 45-day active window: only confirmed digital subscriptions billed within the last 45 days
        LocalDateTime windowStart = activeCutoff.atStartOfDay();
        LocalDateTime windowEnd = currentCycle.nextPayday().atStartOfDay();
        List<BankTransaction> recentWindowTxs =
                txRepo.findByTransactionAtBetweenOrderByTransactionAtDesc(windowStart, windowEnd);

        Map<String, BankTransaction> latestByBrand = new LinkedHashMap<>();
        for (BankTransaction tx : recentWindowTxs) {
            if (!isConfirmedDigitalSubscription(tx)) {
                continue;
            }
            String canonical = RecurringDetector.canonicalSubscriptionName(
                    tx.getDescription(), tx.getOriginalDescription());
            if (canonical.length() < 2) {
                continue;
            }
            String key = canonical.toUpperCase(Locale.ROOT);
            latestByBrand.putIfAbsent(key, tx);
        }

        List<SubscriptionScheduleItem> schedule = new ArrayList<>();
        for (Map.Entry<String, BankTransaction> entry : latestByBrand.entrySet()) {
            String key = entry.getKey();
            BankTransaction latest = entry.getValue();
            String displayName = RecurringDetector.canonicalSubscriptionName(
                    latest.getDescription(), latest.getOriginalDescription());
            String searchKeyword = RecurringDetector.subscriptionSearchKeyword(
                    latest.getDescription(), latest.getOriginalDescription());
            int typicalDay = latest.getTransactionAt().getDayOfMonth();
            LocalDate dueInCycle = mapDayIntoCycle(currentCycle, typicalDay);
            long daysAfterPayday = Math.max(0L, ChronoUnit.DAYS.between(currentCycle.startDate(), dueInCycle));
            long daysUntilDue = ChronoUnit.DAYS.between(today, dueInCycle);
            boolean paid = paidBrands.contains(key);

            schedule.add(new SubscriptionScheduleItem(
                    displayName,
                    searchKeyword,
                    Math.abs(latest.getAmountCents()),
                    typicalDay,
                    dueInCycle,
                    daysAfterPayday,
                    daysUntilDue,
                    paid));
        }

        schedule.sort(Comparator.comparingLong(SubscriptionScheduleItem::daysAfterPayday)
                .thenComparing(SubscriptionScheduleItem::merchant));
        return schedule;
    }

    private boolean isConfirmedDigitalSubscription(BankTransaction tx) {
        return tx.getAmountCents() < 0
                && tx.isRecurring()
                && "subscriptions".equals(tx.getCategory().getSlug());
    }

    private LocalDate mapDayIntoCycle(PaydayCycle cycle, int dayOfMonth) {
        YearMonth startYm = YearMonth.from(cycle.startDate());
        LocalDate candidateInStartMonth = startYm.atDay(Math.min(dayOfMonth, startYm.lengthOfMonth()));
        if (!candidateInStartMonth.isBefore(cycle.startDate())
                && !candidateInStartMonth.isAfter(cycle.endDateInclusive())) {
            return candidateInStartMonth;
        }
        YearMonth endYm = YearMonth.from(cycle.endDateInclusive());
        LocalDate candidateInEndMonth = endYm.atDay(Math.min(dayOfMonth, endYm.lengthOfMonth()));
        if (!candidateInEndMonth.isBefore(cycle.startDate())
                && !candidateInEndMonth.isAfter(cycle.endDateInclusive())) {
            return candidateInEndMonth;
        }
        return cycle.startDate();
    }

    private EnvelopeProgress toEnvelopeProgress(BudgetEnvelope env, long spentCents) {
        long limit = env.getLimitCents();
        long remaining = limit - spentCents;
        int pctUsed = limit > 0 ? (int) Math.min(999, Math.round((spentCents * 100.0) / limit)) : 0;
        String status;
        if (limit > 0 && spentCents > limit) {
            status = "EXCEEDED";
        } else if (pctUsed >= env.getAlertThresholdPct()) {
            status = "WARNING";
        } else {
            status = "OK";
        }
        return new EnvelopeProgress(
                env.getId(),
                CategoryDto.from(env.getCategory()),
                limit,
                spentCents,
                remaining,
                pctUsed,
                env.getAlertThresholdPct(),
                status);
    }
}
