package com.randsafe.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.randsafe.domain.Category;
import com.randsafe.domain.SavingsIntensity;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.BudgetEnvelopeRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CoachInsightCacheRepository;
import com.randsafe.web.dto.AiOrganiseResponse;
import com.randsafe.web.dto.AnalyticsSummaryResponse;
import com.randsafe.web.dto.CoachInsightResponse;
import com.randsafe.web.dto.RecategoriseRequest;
import com.randsafe.web.dto.SafeToSpendResponse;
import com.randsafe.web.dto.UpdateBudgetSettingsRequest;
import com.randsafe.web.dto.UpsertEnvelopeRequest;
import java.io.InputStream;
import java.time.LocalDate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = "randsafe.gemini.api-key=")
class BudgetAndAnalyticsIntegrationTest {

    @Autowired
    private CsvImportService csvImportService;

    @Autowired
    private BudgetService budgetService;

    @Autowired
    private AnalyticsService analyticsService;

    @Autowired
    private CoachService coachService;

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private AiCategorisationService aiCategorisationService;

    @Autowired
    private BankTransactionRepository transactionRepository;

    @Autowired
    private BudgetEnvelopeRepository envelopeRepository;

    @Autowired
    private CoachInsightCacheRepository coachCacheRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @BeforeEach
    void setup() {
        coachCacheRepository.deleteAll();
        envelopeRepository.deleteAll();
        transactionRepository.deleteAll();
        budgetService.updateSettings(new UpdateBudgetSettingsRequest(22, true, SavingsIntensity.FOCUSED, true));

        InputStream sample = getClass().getResourceAsStream("/fixtures/capitec_sample.csv");
        csvImportService.importCsv("CAPITEC", "nov.csv", sample);
    }

    @AfterEach
    void resetSettings() {
        budgetService.updateSettings(new UpdateBudgetSettingsRequest(22, true, SavingsIntensity.FOCUSED, true));
    }

    @Test
    void computesAutoSaveTargetPaydaySplitAndEnvelopeProgress() {
        Category takeaways = categoryRepository.findBySlug("takeaways-dining").orElseThrow();
        budgetService.upsertEnvelope(new UpsertEnvelopeRequest(takeaways.getId(), "2026-11", 10_000L, 80));

        LocalDate today = LocalDate.of(2026, 11, 29);
        SafeToSpendResponse dash = budgetService.computeSafeToSpend("2026-11", today);

        assertThat(dash.cycleKey()).isEqualTo("2026-11");
        assertThat(dash.cycleStart()).isEqualTo(LocalDate.of(2026, 11, 20)); // Nov 22 is Sunday -> Fri Nov 20
        assertThat(dash.cycleIncomeCents()).isEqualTo(250_000L); // R2500 allowance (refunds do not inflate income)
        assertThat(dash.essentialSpentCents()).isEqualTo(24_450L); // Checkers R145.50 + Netflix R99
        assertThat(dash.wantsSpentCents()).isEqualTo(15_490L); // Uber Eats R85 + Pending KFC R69.90
        assertThat(dash.feesSpentCents()).isEqualTo(200L); // R2 Insf Funds fee
        assertThat(dash.pendingSpentCents()).isEqualTo(6_990L);
        assertThat(dash.totalSpentCents()).isEqualTo(40_140L);

        // Auto-derived save target (FOCUSED = 60% of saveable surplus)
        assertThat(dash.saveableSurplusCents()).isEqualTo(250_000L - 24_450L);
        assertThat(dash.autoSaveTargetCents()).isEqualTo(Math.round((250_000L - 24_450L) * 0.60));

        // Payday Cash-Withdraw Split sums exactly to cycleIncomeCents
        long splitSum = dash.paydayPlan().lockInSavingsCents()
                + dash.paydayPlan().keepOnCardCents()
                + dash.paydayPlan().withdrawAsCashCents();
        assertThat(splitSum).isEqualTo(dash.cycleIncomeCents());
        assertThat(dash.paydayPlan().recurringSubscriptionsCents()).isEqualTo(9_900L);

        // Takeaways envelope (limit R100, spent R154.90 -> EXCEEDED)
        assertThat(dash.envelopes()).hasSize(1);
        assertThat(dash.envelopes().getFirst().status()).isEqualTo("EXCEEDED");
        assertThat(dash.envelopes().getFirst().spentCents()).isEqualTo(15_490L);

        // Settled balance R2484.00 minus R69.90 pending KFC hold = R2414.10 available immediately!
        assertThat(dash.settledBalanceCents()).isEqualTo(248_400L);
        assertThat(dash.currentBalanceCents()).isEqualTo(241_410L);
        assertThat(dash.excludedDepositsCents()).isEqualTo(12_000L); // R120 refund excluded from income
        assertThat(dash.cycleDeposits()).hasSize(2);

        // Switching to STRICT (75%) increases autoSaveTargetCents without any manual slider
        budgetService.updateSettings(new UpdateBudgetSettingsRequest(22, true, SavingsIntensity.STRICT, true));
        SafeToSpendResponse strictDash = budgetService.computeSafeToSpend("2026-11", today);
        assertThat(strictDash.autoSaveTargetCents()).isGreaterThan(dash.autoSaveTargetCents());

        // Excluding a deposit as Reimbursements & Lending drops cycleIncomeCents cleanly
        Category reimbursements = categoryRepository.findBySlug("reimbursements").orElseThrow();
        var allowanceDeposit = dash.cycleDeposits().stream()
                .filter(SafeToSpendResponse.DepositItem::countedAsIncome)
                .findFirst()
                .orElseThrow();
        transactionService.recategorise(
                allowanceDeposit.id(), new RecategoriseRequest(reimbursements.getId(), false, null));
        SafeToSpendResponse afterExclude = budgetService.computeSafeToSpend("2026-11", today);
        assertThat(afterExclude.cycleIncomeCents()).isEqualTo(0L);
        assertThat(afterExclude.excludedDepositsCents()).isEqualTo(262_000L);
    }

    @Test
    void buildsMoneyLeaksCategoryAveragesStingReportAndAiOrganiseFallback() {
        LocalDate today = LocalDate.of(2026, 11, 29);

        AnalyticsSummaryResponse analytics = analyticsService.buildSummary("2026-11", 6, today);
        assertThat(analytics.categoryBreakdown()).isNotEmpty();
        assertThat(analytics.categoryAverages()).isNotEmpty();
        assertThat(analytics.avgMonthlyEssentialCents()).isEqualTo(24_450L);
        assertThat(analytics.avgMonthlyDiscretionaryCents()).isEqualTo(15_690L);
        assertThat(analytics.moneyLeaks().wantsTotalCents()).isEqualTo(15_490L);
        assertThat(analytics.moneyLeaks().bankFeesTotalCents()).isEqualTo(200L);
        assertThat(analytics.moneyLeaks().recurringMonthlyCents()).isEqualTo(9_900L);
        assertThat(analytics.moneyLeaks().recurringAnnualizedCents()).isEqualTo(9_900L * 12L);
        assertThat(analytics.stingReport().missedSavingsCents()).isGreaterThan(0L);

        // AI organiser runs cleanly in local heuristic mode when no Gemini key is configured
        AiOrganiseResponse org = aiCategorisationService.organiseUncategorised();
        assertThat(org.provider()).isEqualTo("LOCAL_HEURISTIC");
        assertThat(org.merchantsAnalysed()).isGreaterThan(0);

        // Verify anonymised coach payload has zero account numbers or raw descriptions
        SafeToSpendResponse dash = budgetService.computeSafeToSpend("2026-11", today);
        String anonJson = coachService.buildAnonymisedContextJson(dash, analytics);
        assertThat(anonJson).doesNotContain("9999000001");
        assertThat(anonJson).doesNotContain("Card 1234");
        assertThat(anonJson).doesNotContain("Braamfontein");

        // Coach fallback + caching
        CoachInsightResponse first = coachService.getInsights("2026-11", false, today);
        assertThat(first.provider()).isEqualTo("LOCAL_FALLBACK");
        assertThat(first.cached()).isFalse();
        assertThat(first.verdict()).isNotBlank();
        assertThat(first.actionSteps()).isNotEmpty();

        CoachInsightResponse second = coachService.getInsights("2026-11", false, today);
        assertThat(second.cached()).isTrue();
        assertThat(second.verdict()).isEqualTo(first.verdict());

        CoachInsightResponse refreshed = coachService.getInsights("2026-11", true, today);
        assertThat(refreshed.cached()).isFalse();
    }
}
