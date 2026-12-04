package com.randsafe.service;

import com.randsafe.domain.DisplayNameSource;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CoachInsightCacheRepository;
import com.randsafe.web.dto.ReapplyRulesResponse;
import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Runs the automatic background data-hygiene pipeline (rules + outgoing P2P grouping +
 * recurring payday allowance detection + optional Gemini AI categorisation + strict digital
 * subscription tagging) automatically on CSV import and once on startup for existing data.
 */
@Service
public class DataCleanupService {

    private static final Logger log = LoggerFactory.getLogger(DataCleanupService.class);

    private final BankTransactionRepository txRepo;
    private final CoachInsightCacheRepository coachCacheRepo;
    private final CategorisationService categorisationService;
    private final AllowanceDetector allowanceDetector;
    private final AiCategorisationService aiCategorisationService;
    private final RecurringDetector recurringDetector;

    public DataCleanupService(
            BankTransactionRepository txRepo,
            CoachInsightCacheRepository coachCacheRepo,
            CategorisationService categorisationService,
            AllowanceDetector allowanceDetector,
            AiCategorisationService aiCategorisationService,
            RecurringDetector recurringDetector) {
        this.txRepo = txRepo;
        this.coachCacheRepo = coachCacheRepo;
        this.categorisationService = categorisationService;
        this.allowanceDetector = allowanceDetector;
        this.aiCategorisationService = aiCategorisationService;
        this.recurringDetector = recurringDetector;
    }

    /**
     * Full automatic cleanup run right after a CSV upload.
     * Attempts Gemini AI categorisation on uncategorised ("other") merchants and falls back
     * gracefully to local SA rules if offline or quota-limited so CSV import never fails.
     */
    @Transactional
    public void cleanAfterImport() {
        refreshCleanDisplayNames();
        categorisationService.reapplyRulesToUnlockedTransactions();
        try {
            aiCategorisationService.organiseUncategorisedAutomatically(true);
            aiCategorisationService.cleanVerboseNamesWithAi();
        } catch (Exception ex) {
            log.warn("Auto-organise fallback during import: {}", ex.getMessage());
            allowanceDetector.detectAndClassifyIncome();
            recurringDetector.detectAndFlagRecurring();
        }
        coachCacheRepo.deleteAll();
    }

    /**
     * Fast local reapply of rules + clean merchant display names + allowance detection + strict subscription tagging.
     */
    @Transactional
    public ReapplyRulesResponse reapplyAllClean() {
        int namesUpdated = refreshCleanDisplayNames();
        ReapplyRulesResponse rulesRes = categorisationService.reapplyRulesToUnlockedTransactions();
        int incomeUpdated = allowanceDetector.detectAndClassifyIncome();
        int recurringUpdated = recurringDetector.detectAndFlagRecurring();
        if (namesUpdated > 0 || rulesRes.updatedTransactions() > 0 || incomeUpdated > 0 || recurringUpdated > 0) {
            coachCacheRepo.deleteAll();
        }
        return new ReapplyRulesResponse(
                rulesRes.evaluatedTransactions(),
                rulesRes.updatedTransactions() + incomeUpdated);
    }

    @Transactional
    public int refreshCleanDisplayNames() {
        var all = txRepo.findAll();
        int updated = 0;
        for (var tx : all) {
            if (tx.getDisplayNameSource() != null && tx.getDisplayNameSource() != DisplayNameSource.RULE) {
                continue;
            }
            String clean = MerchantNameCleaner.clean(tx.getDescription(), tx.getOriginalDescription());
            if (tx.updateDisplayName(clean, DisplayNameSource.RULE)) {
                txRepo.save(tx);
                updated++;
            }
        }
        return updated;
    }

    /**
     * Automatically cleans already-imported local H2 data on startup without making blocking
     * external network calls (scrubs legacy false recurring flags like KFC, applies P2P
     * Transfers & Lending grouping, and separates recurring payday allowance from ad-hoc Money In).
     * When Gemini is configured, also launches a non-blocking background pass to shorten any
     * remaining verbose/cryptic RULE-sourced transaction names across all categories.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void cleanExistingDataOnStartup() {
        if (txRepo.count() == 0) {
            return;
        }
        try {
            ReapplyRulesResponse res = reapplyAllClean();
            aiCategorisationService.organiseUncategorisedAutomatically(false);
            log.info(
                    "Randsafe startup data hygiene complete: evaluated {} unlocked transactions, updated {}",
                    res.evaluatedTransactions(),
                    res.updatedTransactions());
            if (aiCategorisationService.isGeminiConfigured()) {
                CompletableFuture.runAsync(() -> {
                    try {
                        aiCategorisationService.cleanVerboseNamesWithAi();
                    } catch (Exception ex) {
                        log.warn("Background AI display-name cleanup skipped: {}", ex.getMessage());
                    }
                });
            }
        } catch (Exception ex) {
            log.warn("Startup data hygiene skipped: {}", ex.getMessage());
        }
    }
}
