package com.randsafe.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.Category;
import com.randsafe.domain.SavingsIntensity;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CoachInsightCacheRepository;
import com.randsafe.web.dto.AnalyticsSummaryResponse;
import com.randsafe.web.dto.RecategoriseRequest;
import com.randsafe.web.dto.SafeToSpendResponse;
import com.randsafe.web.dto.SafeToSpendResponse.SubscriptionScheduleItem;
import com.randsafe.web.dto.UpdateBudgetSettingsRequest;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = "randsafe.gemini.api-key=")
class DataIntegrityCleanupIntegrationTest {

    @Autowired
    private CsvImportService csvImportService;

    @Autowired
    private BudgetService budgetService;

    @Autowired
    private AnalyticsService analyticsService;

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private DataCleanupService dataCleanupService;

    @Autowired
    private BankTransactionRepository txRepo;

    @Autowired
    private CategoryRepository categoryRepo;

    @Autowired
    private CoachInsightCacheRepository coachCacheRepo;

    @BeforeEach
    void setup() {
        coachCacheRepo.deleteAll();
        txRepo.deleteAll();
        budgetService.updateSettings(new UpdateBudgetSettingsRequest(22, true, SavingsIntensity.FOCUSED, true));
    }

    @Test
    void separatesRecurringAllowanceFromAdHocDepositsAndGroupsOutgoingP2pAndStrictActiveSubscriptions() {
        String csv = """
                Nr,Account,Posting Date,Transaction Date,Description,Original Description,Parent Category,Category,Money In,Money Out,Fee,Balance
                1,9999000001,2026-06-22,2026-06-22 08:00,Payment Received: Parent Monthly,EFT PARENT JUNE,Income,Payment Received,2000.00,,,2000.00
                2,9999000001,2026-06-25,2026-06-25 13:00,KFC Braamfontein (Card 1234),KFC BRAAMFONTEIN ZA,Food,Takeaways,,-89.90,,1910.10
                3,9999000001,2026-06-28,2026-06-28 09:00,DSTV BoxOffice,DSTV MULTICHOICE,Entertainment,Digital Subscriptions,,-149.00,,1761.10
                4,9999000001,2026-07-22,2026-07-22 08:00,Payment Received: Parent Monthly,EFT PARENT JULY,Income,Payment Received,2000.00,,,3761.10
                5,9999000001,2026-07-24,2026-07-24 12:30,KFC Hatfield (Card 1234),KFC HATFIELD ZA,Food,Takeaways,,-89.90,,3671.20
                6,9999000001,2026-07-28,2026-07-28 09:00,DSTV BoxOffice,DSTV MULTICHOICE,Entertainment,Digital Subscriptions,,-149.00,,3522.20
                7,9999000001,2026-08-10,2026-08-10 10:00,Payment Received: Parent Monthly,EFT BAG MONEY,Income,Payment Received,500.00,,,4022.20
                8,9999000001,2026-08-21,2026-08-21 08:00,Payment Received: Parent Monthly,EFT PARENT AUG,Income,Payment Received,2000.00,,,6022.20
                9,9999000001,2026-08-24,2026-08-24 14:00,KFC Parktown (Card 1234),KFC PARKTOWN ZA,Food,Takeaways,,-89.90,,5932.30
                10,9999000001,2026-08-26,2026-08-26 07:00,Spotify SA (Card 1234),SPOTIFY SA,Entertainment,Digital Subscriptions,,-64.99,,5867.31
                11,9999000001,2026-09-05,2026-09-05 16:00,PayShap Received: Friend Thabo,PAYSHAP THABO,Income,Payment Received,400.00,,,6267.31
                12,9999000001,2026-09-22,2026-09-22 08:00,Payment Received: Parent Monthly,EFT PARENT SEP,Income,Payment Received,2000.00,,,8267.31
                13,9999000001,2026-09-25,2026-09-25 13:10,KFC Braamfontein (Card 1234),KFC BRAAMFONTEIN ZA,Food,Takeaways,,-89.90,,8177.41
                14,9999000001,2026-10-22,2026-10-22 08:00,Payment Received: Parent Monthly,EFT PARENT OCT,Income,Payment Received,2000.00,,,10177.41
                15,9999000001,2026-10-25,2026-10-25 13:15,KFC Braamfontein (Card 1234),KFC BRAAMFONTEIN ZA,Food,Takeaways,,-89.90,,10087.51
                16,9999000001,2026-10-27,2026-10-27 06:00,Google *Gemini (Card 1234),GOOGLE *GEMINI ZA,Entertainment,Digital Subscriptions,,-379.00,,9708.51
                17,9999000001,2026-10-29,2026-10-29 06:00,Uber *One (Card 1234),UBER *ONE MEMBERSHIP,Transport,Other Transport,,-49.99,,9658.52
                18,9999000001,2026-11-01,2026-11-01 00:05,Interest Received,CREDIT INTEREST,Income,Interest,1.80,,,9660.32
                19,9999000001,2026-11-20,2026-11-20 08:00,Payment Received: Parent Monthly,EFT PARENT NOV,Income,Payment Received,2000.00,,,11660.32
                20,9999000001,2026-11-21,2026-11-21 15:00,PayShap Received: Friend Sipho,PAYSHAP SIPHO,Income,Payment Received,350.00,,,12010.32
                21,9999000001,2026-11-22,2026-11-22 11:00,Banking App Payment: Friend Lerato,BANKING APP PAYMENT LERATO,Other,Uncategorised,,-400.00,,11610.32
                22,9999000001,2026-11-23,2026-11-23 12:00,PayShap Payment: 0821234567,PAYSHAP PAYMENT 0821234567,Other,Other Payments,,-250.00,,11360.32
                23,9999000001,2026-11-24,2026-11-24 13:00,KFC Braamfontein (Card 1234),KFC BRAAMFONTEIN ZA,Food,Takeaways,,-89.90,,11270.42
                24,9999000001,2026-11-25,2026-11-25 06:00,Netflix.com Los Gatos (Card 1234),NETFLIX.COM,Entertainment,Digital Subscriptions,,-99.00,,11171.42
                25,9999000001,2026-11-26,2026-11-26 06:00,Google *YouTube Music (Card 1234),GOOGLE *YOUTUBE MUSIC,Entertainment,Digital Subscriptions,,-59.99,,11111.43
                26,9999000001,2026-11-27,2026-11-27 10:00,Banking App Payment: Campus Barber,BANKING APP PAYMENT BARBER,Other,Uncategorised,,-120.00,,10991.43
                27,9999000001,2026-11-27,2026-11-27 18:00,Uber Eats Johannesburg (Card 1234),UBER EATS JOHANNESBURG ZA,Food,Takeaways,,-140.00,,10851.43
                28,9999000001,2026-11-28,2026-11-28 09:00,Uber *Trip Help.Uber.Com (Card 1234),UBER *TRIP ZA,Transport,Other Transport,,-75.00,,10776.43
                29,9999000001,2026-11-28,2026-11-28 06:00,Google *Google One (Card 1234),GOOGLE *GOOGLE ONE STORAGE,Entertainment,Digital Subscriptions,,-39.00,,10737.43
                """;

        // 1. Upload runs the full cleanup pipeline AUTOMATICALLY (no manual button needed!)
        csvImportService.importCsv("CAPITEC", "six_months.csv", new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8)));

        LocalDate today = LocalDate.of(2026, 11, 29);

        // 2. Verify Honest Income across 6 months: ONLY the 6 x R2,000 allowances = R12,000!
        //    (Parent's R500 bag transfer, friend PayShaps R400 + R350, and R1.80 interest are excluded!)
        AnalyticsSummaryResponse sixMonth = analyticsService.buildSummary("2026-11", 6, today);
        assertThat(sixMonth.stingReport().totalIncomePeriodCents()).isEqualTo(1_200_000L);

        SafeToSpendResponse novDash = budgetService.computeSafeToSpend("2026-11", today);
        assertThat(novDash.cycleIncomeCents()).isEqualTo(200_000L); // R2,000 allowance ONLY
        assertThat(novDash.excludedDepositsCents()).isEqualTo(35_000L); // R350 friend PayShap excluded cleanly

        // 3. Verify Outgoing P2P transfers auto-grouped into Transfers & Lending (NOT inflating Wants!)
        //    Nov spending = KFC (R89.90) + Uber Eats (R140) in Wants; Netflix (R99) + YouTube (R59.99) + Uber Trip (R75) + Google One (R39) in Essentials
        assertThat(novDash.wantsSpentCents()).isEqualTo(8_990L + 14_000L);
        assertThat(novDash.essentialSpentCents()).isEqualTo(15_899L + 7_500L + 3_900L);

        //    User taps Campus Barber transfer to count it as Shopping & Personal -> locks and updates Wants!
        BankTransaction barber = txRepo.findAll().stream()
                .filter(tx -> tx.getDescription().contains("Campus Barber"))
                .findFirst()
                .orElseThrow();
        assertThat(barber.getCategory().getSlug()).isEqualTo("reimbursements");
        assertThat(barber.getCategory().getName()).isEqualTo("Transfers & Lending");

        Category shopping = categoryRepo.findBySlug("shopping-personal").orElseThrow();
        transactionService.recategorise(barber.getId(), new RecategoriseRequest(shopping.getId(), false, null));
        dataCleanupService.reapplyAllClean(); // locked user override must survive re-clean!

        SafeToSpendResponse afterBarber = budgetService.computeSafeToSpend("2026-11", today);
        assertThat(afterBarber.wantsSpentCents()).isEqualTo(8_990L + 14_000L + 12_000L);

        // 4. Verify Strict Digital Subscriptions ONLY (45-day active window):
        //    - KFC bought 6 consecutive months at R89.90 -> NEVER recurring, NEVER a subscription!
        //    - DSTV paid twice months ago -> NEVER recurring, NEVER a subscription!
        //    - Spotify last billed 3+ months ago -> dropped by 45-day active window!
        //    - Active within 45 days: Netflix, YouTube, Google One, Google Gemini, Uber One!
        List<BankTransaction> kfcRows = txRepo.findAll().stream()
                .filter(tx -> tx.getDescription().contains("KFC"))
                .toList();
        assertThat(kfcRows).hasSize(6).allSatisfy(tx -> assertThat(tx.isRecurring()).isFalse());

        List<BankTransaction> dstvRows = txRepo.findAll().stream()
                .filter(tx -> tx.getDescription().contains("DSTV"))
                .toList();
        assertThat(dstvRows).hasSize(2).allSatisfy(tx -> assertThat(tx.isRecurring()).isFalse());

        List<SubscriptionScheduleItem> subs = afterBarber.upcomingSubscriptions();
        List<String> subNames = subs.stream().map(SubscriptionScheduleItem::merchant).toList();
        assertThat(subNames).containsExactlyInAnyOrder("Netflix", "YouTube", "Google One", "Google Gemini", "Uber One");
        assertThat(subNames).doesNotContain("KFC Braamfontein", "DSTV BoxOffice", "Spotify", "Uber", "Uber Eats");

        // Verify paid vs still-due accuracy
        assertThat(subs).filteredOn(s -> s.merchant().equals("Netflix")).first().extracting(SubscriptionScheduleItem::paidThisCycle).isEqualTo(true);
        assertThat(subs).filteredOn(s -> s.merchant().equals("YouTube")).first().extracting(SubscriptionScheduleItem::paidThisCycle).isEqualTo(true);
        assertThat(subs).filteredOn(s -> s.merchant().equals("Google Gemini")).first().extracting(SubscriptionScheduleItem::paidThisCycle).isEqualTo(false);
        assertThat(subs).filteredOn(s -> s.merchant().equals("Uber One")).first().extracting(SubscriptionScheduleItem::paidThisCycle).isEqualTo(false);
        assertThat(afterBarber.remainingSubscriptionsDueCents()).isEqualTo(37_900L + 4_999L);

        // 5. Verify 3-Way Extra Money via dedicated updateIncomeBucket endpoint:
        //    flipping Nov's R350 deposit to EXTRA adds 100% directly to spendable pool / remaining budget
        //    WITHOUT inflating Allowance or raising autoSaveTargetCents!
        var excludedDeposit = afterBarber.cycleDeposits().stream()
                .filter(d -> "EXCLUDED".equals(d.incomeBucket()))
                .findFirst()
                .orElseThrow();
        transactionService.updateIncomeBucket(excludedDeposit.id(), "EXTRA");

        SafeToSpendResponse withExtra = budgetService.computeSafeToSpend("2026-11", today);
        assertThat(withExtra.cycleIncomeCents()).isEqualTo(200_000L); // base allowance unchanged!
        assertThat(withExtra.extraIncomeCents()).isEqualTo(35_000L); // R350 extra!
        assertThat(withExtra.autoSaveTargetCents()).isEqualTo(afterBarber.autoSaveTargetCents()); // save target unchanged!
        assertThat(withExtra.remainingBudgetCents()).isEqualTo(afterBarber.remainingBudgetCents() + 35_000L); // 100% spendable!

        // 6. Verify Deduplicated Clean Merchant Naming & Concrete Real-Data Examples:
        //    KFC Braamfontein + KFC Hatfield + KFC Parktown ALL merge into ONE "KFC" entry with 6 visits!
        AnalyticsSummaryResponse cleanStats = analyticsService.buildSummary("2026-11", 6, today);
        assertThat(cleanStats.moneyLeaks().topImpulseMerchants())
                .filteredOn(m -> m.merchant().equals("KFC"))
                .hasSize(1)
                .first()
                .satisfies(kfc -> {
                    assertThat(kfc.swipeCount()).isEqualTo(6);
                    assertThat(kfc.totalSpentCents()).isEqualTo(6 * 8_990L);
                });
        assertThat(cleanStats.stingReport().concreteExamples()).isNotEmpty();
        assertThat(cleanStats.stingReport().concreteExamples().getFirst().title()).contains("KFC");

        // 7. Verify Parent-Company Isolation (Uber One != Uber Eats != Uber; Google One != YouTube)
        //    AND exact 1:1 count/total match between Top Wants card and scoped drilldown query!
        var uberOneOnly = transactionService.searchTransactions(
                null, null, null, com.randsafe.domain.EntryType.EXPENSE, null, "Uber One", null, null, true, null, "date_desc", 0, 50);
        assertThat(uberOneOnly.totalElements()).isEqualTo(1);
        assertThat(uberOneOnly.totalAmountCents()).isEqualTo(-4_999L);

        var googleOneOnly = transactionService.searchTransactions(
                null, null, null, com.randsafe.domain.EntryType.EXPENSE, null, "Google One", null, null, true, null, "date_desc", 0, 50);
        assertThat(googleOneOnly.totalElements()).isEqualTo(1);
        assertThat(googleOneOnly.totalAmountCents()).isEqualTo(-3_900L);

        var youtubeOnly = transactionService.searchTransactions(
                null, null, null, com.randsafe.domain.EntryType.EXPENSE, null, "YouTube", null, null, true, null, "date_desc", 0, 50);
        assertThat(youtubeOnly.totalElements()).isEqualTo(1);
        assertThat(youtubeOnly.totalAmountCents()).isEqualTo(-5_999L);

        // 3-month window Top Wants vs Drilldown 1:1 match
        AnalyticsSummaryResponse threeMonth = analyticsService.buildSummary("2026-11", 3, today);
        var kfcTop = threeMonth.moneyLeaks().topImpulseMerchants().stream()
                .filter(m -> m.merchant().equals("KFC"))
                .findFirst()
                .orElseThrow();
        var kfcDrilldown = transactionService.searchTransactions(
                threeMonth.windowStart(),
                threeMonth.windowEnd(),
                null,
                com.randsafe.domain.EntryType.EXPENSE,
                com.randsafe.domain.SpendingGroup.WANT,
                kfcTop.merchant(),
                null,
                null,
                null,
                null,
                "date_desc",
                0,
                50);
        assertThat(kfcDrilldown.totalElements()).isEqualTo(kfcTop.swipeCount());
        assertThat(Math.abs(kfcDrilldown.totalAmountCents())).isEqualTo(kfcTop.totalSpentCents());
    }

    @Test
    void merchantNameCleanerStripsSaGatewaysAndProtectsAiAndUserNames() {
        assertThat(MerchantNameCleaner.clean("YOCO *CAMPUS COFFEE PTY LTD #12", ""))
                .isEqualTo("Campus Coffee");
        assertThat(MerchantNameCleaner.clean("IKHOKHA *ABC HOLDINGS T/A FRESH CUTS ZA", ""))
                .isEqualTo("Fresh Cuts");
        assertThat(MerchantNameCleaner.clean("PAYFAST *STUDY BOOKS (PTY) LTD", ""))
                .isEqualTo("Study Books");
        assertThat(MerchantNameCleaner.needsAiNamingCleanup("KFC", "KFC Braamfontein")).isFalse();
        assertThat(MerchantNameCleaner.needsAiNamingCleanup("Some Very Long Cryptic Merchant Name Here", "")).isTrue();

        String namesCsv = """
                Nr,Account,Posting Date,Transaction Date,Description,Original Description,Parent Category,Category,Money In,Money Out,Fee,Balance
                1,9999000001,2026-11-10,2026-11-10 11:00,YOCO *CAMPUS COFFEE PTY LTD #12,YOCO *CAMPUS COFFEE PTY LTD #12,Living,Other,,-45.00,,1000.00
                2,9999000001,2026-11-11,2026-11-11 12:00,POS Purchase UNUSUAL LONG VENDOR NAME 88421,POS Purchase UNUSUAL LONG VENDOR NAME 88421,Living,Other,,-80.00,,920.00
                """;
        var imported = csvImportService.importCsv(
                "CAPITEC",
                "names-test.csv",
                new ByteArrayInputStream(namesCsv.getBytes(StandardCharsets.UTF_8)));
        assertThat(imported.importedRows()).isEqualTo(2);

        var txs = txRepo.findAll();
        var coffee = txs.stream()
                .filter(t -> t.getDescription().contains("CAMPUS COFFEE"))
                .findFirst()
                .orElseThrow();
        var vendor = txs.stream()
                .filter(t -> t.getDescription().contains("UNUSUAL LONG VENDOR"))
                .findFirst()
                .orElseThrow();

        assertThat(coffee.getDisplayName()).isEqualTo("Campus Coffee");

        // Simulate AI-cleaned name and confirm RULE refresh never overwrites AI
        assertThat(vendor.updateDisplayName("Campus Vendor", com.randsafe.domain.DisplayNameSource.AI)).isTrue();
        txRepo.save(vendor);
        dataCleanupService.refreshCleanDisplayNames();
        assertThat(txRepo.findById(vendor.getId()).orElseThrow().getDisplayName()).isEqualTo("Campus Vendor");

        // Simulate USER manual rename via recategorise and confirm neither RULE nor AI overwrites USER
        var shopping = categoryRepo.findBySlug("shopping-personal").orElseThrow();
        var renamed = transactionService.recategorise(
                vendor.getId(), new RecategoriseRequest(shopping.getId(), false, null, "My Local Spot"));
        assertThat(renamed.displayName()).isEqualTo("My Local Spot");

        dataCleanupService.refreshCleanDisplayNames();
        var reloaded = txRepo.findById(vendor.getId()).orElseThrow();
        assertThat(reloaded.getDisplayName()).isEqualTo("My Local Spot");
        assertThat(reloaded.updateDisplayName("AI Attempt", com.randsafe.domain.DisplayNameSource.AI)).isFalse();
        assertThat(reloaded.getDisplayName()).isEqualTo("My Local Spot");
    }
}
