package com.randsafe.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.Category;
import com.randsafe.domain.RuleMatchField;
import com.randsafe.domain.RuleMatchType;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CategoryRuleRepository;
import com.randsafe.web.dto.CategoryRuleDto;
import com.randsafe.web.dto.ReapplyRulesResponse;
import com.randsafe.web.dto.RecategoriseRequest;
import com.randsafe.web.dto.TransactionDto;
import com.randsafe.web.dto.UpsertRuleRequest;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class CategorisationServiceIntegrationTest {

    @Autowired
    private CsvImportService csvImportService;

    @Autowired
    private CategorisationService categorisationService;

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private BankTransactionRepository transactionRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private CategoryRuleRepository ruleRepository;

    private final List<Long> createdRuleIds = new ArrayList<>();

    @BeforeEach
    void setup() {
        transactionRepository.deleteAll();
        createdRuleIds.clear();
    }

    @AfterEach
    void cleanupRules() {
        for (Long id : createdRuleIds) {
            if (ruleRepository.existsById(id)) {
                ruleRepository.deleteById(id);
            }
        }
    }

    @Test
    void rejectsInvalidRegexPattern() {
        Category entertainment = categoryRepository.findBySlug("entertainment").orElseThrow();

        UpsertRuleRequest badRegex = new UpsertRuleRequest(
                entertainment.getId(), RuleMatchField.DESCRIPTION, RuleMatchType.REGEX, "[unclosed", 5, true);

        assertThatThrownBy(() -> categorisationService.createRule(badRegex))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid regex");
    }

    @Test
    void reapplyUpdatesUnlockedTransactionsAndRespectsManualLocks() {
        InputStream sample = getClass().getResourceAsStream("/fixtures/capitec_sample.csv");
        csvImportService.importCsv("CAPITEC", "nov.csv", sample);

        Category entertainment = categoryRepository.findBySlug("entertainment").orElseThrow();
        Category personal = categoryRepository.findBySlug("shopping-personal").orElseThrow();

        BankTransaction kfc = transactionRepository.findAll().stream()
                .filter(t -> t.getDescription().contains("KFC"))
                .findFirst()
                .orElseThrow();
        BankTransaction uberEats = transactionRepository.findAll().stream()
                .filter(t -> t.getDescription().contains("Uber Eats"))
                .findFirst()
                .orElseThrow();

        // Manually lock KFC to Shopping & Personal
        TransactionDto lockedKfc = transactionService.recategorise(
                kfc.getId(), new RecategoriseRequest(personal.getId(), false, null));
        assertThat(lockedKfc.category().slug()).isEqualTo("shopping-personal");
        assertThat(lockedKfc.categoryLocked()).isTrue();

        // Create high-priority rules targeting both KFC and Uber Eats -> Entertainment
        CategoryRuleDto kfcRule = categorisationService.createRule(new UpsertRuleRequest(
                entertainment.getId(), RuleMatchField.DESCRIPTION, RuleMatchType.CONTAINS, "KFC", 1, true));
        createdRuleIds.add(kfcRule.id());

        CategoryRuleDto uberRule = categorisationService.createRule(new UpsertRuleRequest(
                entertainment.getId(), RuleMatchField.DESCRIPTION, RuleMatchType.CONTAINS, "Uber Eats", 1, true));
        createdRuleIds.add(uberRule.id());

        // Reapply rules: Uber Eats should change to Entertainment, locked KFC must remain Shopping & Personal
        ReapplyRulesResponse result = categorisationService.reapplyRulesToUnlockedTransactions();
        assertThat(result.updatedTransactions()).isGreaterThanOrEqualTo(1);

        BankTransaction reloadedKfc = transactionRepository.findById(kfc.getId()).orElseThrow();
        BankTransaction reloadedUber = transactionRepository.findById(uberEats.getId()).orElseThrow();

        assertThat(reloadedKfc.getCategory().getSlug()).isEqualTo("shopping-personal");
        assertThat(reloadedKfc.isCategoryLocked()).isTrue();
        assertThat(reloadedUber.getCategory().getSlug()).isEqualTo("entertainment");
        assertThat(reloadedUber.isCategoryLocked()).isFalse();
    }

    @Test
    void recategoriseWithCreateRulePersistsRuleAndUpdatesMatchingTransactions() {
        InputStream sample = getClass().getResourceAsStream("/fixtures/capitec_sample.csv");
        csvImportService.importCsv("CAPITEC", "nov.csv", sample);

        Category education = categoryRepository.findBySlug("education").orElseThrow();
        BankTransaction uberEats = transactionRepository.findAll().stream()
                .filter(t -> t.getDescription().contains("Uber Eats"))
                .findFirst()
                .orElseThrow();

        int rulesBefore = categorisationService.listRules().size();

        TransactionDto updated = transactionService.recategorise(
                uberEats.getId(), new RecategoriseRequest(education.getId(), true, "Uber Eats"));

        assertThat(updated.category().slug()).isEqualTo("education");
        assertThat(updated.categoryLocked()).isTrue();

        List<CategoryRuleDto> rulesAfter = categorisationService.listRules();
        assertThat(rulesAfter).hasSize(rulesBefore + 1);
        rulesAfter.stream()
                .filter(r -> "Uber Eats".equals(r.pattern()) && r.category().id().equals(education.getId()))
                .forEach(r -> createdRuleIds.add(r.id()));
    }
}
