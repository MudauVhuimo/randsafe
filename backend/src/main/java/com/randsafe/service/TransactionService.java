package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.Category;
import com.randsafe.domain.EntryType;
import com.randsafe.domain.RuleMatchField;
import com.randsafe.domain.RuleMatchType;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.web.dto.PagedResponse;
import com.randsafe.web.dto.RecategoriseRequest;
import com.randsafe.web.dto.TransactionDto;
import com.randsafe.web.dto.UpsertRuleRequest;
import jakarta.persistence.criteria.Predicate;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TransactionService {

    private static final Pattern CARD_TAG = Pattern.compile("\\s*\\(Card\\s+\\d+\\)\\s*$", Pattern.CASE_INSENSITIVE);

    private final BankTransactionRepository txRepo;
    private final CategoryRepository categoryRepo;
    private final CategorisationService categorisationService;

    public TransactionService(
            BankTransactionRepository txRepo,
            CategoryRepository categoryRepo,
            CategorisationService categorisationService) {
        this.txRepo = txRepo;
        this.categoryRepo = categoryRepo;
        this.categorisationService = categorisationService;
    }

    @Transactional(readOnly = true)
    public PagedResponse<TransactionDto> searchTransactions(
            LocalDate from,
            LocalDate to,
            Long categoryId,
            EntryType entryType,
            String search,
            Boolean pendingOnly,
            Boolean recurringOnly,
            int page,
            int size) {
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.min(Math.max(1, size), 200);

        Specification<BankTransaction> filter = (root, query, cb) -> {
            List<Predicate> conditions = new ArrayList<>();
            if (from != null) {
                conditions.add(cb.greaterThanOrEqualTo(root.get("transactionAt"), from.atStartOfDay()));
            }
            if (to != null) {
                conditions.add(cb.lessThanOrEqualTo(root.get("transactionAt"), to.atTime(LocalTime.MAX)));
            }
            if (categoryId != null) {
                conditions.add(cb.equal(root.get("category").get("id"), categoryId));
            }
            if (entryType != null) {
                conditions.add(cb.equal(root.get("entryType"), entryType));
            }
            if (Boolean.TRUE.equals(pendingOnly)) {
                conditions.add(cb.isTrue(root.get("pending")));
            }
            if (Boolean.TRUE.equals(recurringOnly)) {
                conditions.add(cb.isTrue(root.get("recurring")));
            }
            if (search != null && !search.isBlank()) {
                String term = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                conditions.add(cb.or(
                        cb.like(cb.lower(root.get("description")), term),
                        cb.like(cb.lower(root.get("originalDescription")), term)));
            }
            return cb.and(conditions.toArray(Predicate[]::new));
        };

        PageRequest pageable = PageRequest.of(clampedPage, clampedSize, Sort.by(Sort.Direction.DESC, "transactionAt"));
        return PagedResponse.from(txRepo.findAll(filter, pageable).map(TransactionDto::from));
    }

    @Transactional
    public TransactionDto recategorise(UUID id, RecategoriseRequest req) {
        BankTransaction tx = txRepo.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Transaction not found: " + id));
        Category target = categoryRepo.findById(req.categoryId())
                .orElseThrow(() -> new NoSuchElementException("Category not found: " + req.categoryId()));

        tx.setCategory(target, true);
        txRepo.save(tx);

        if (req.createRule()) {
            String pattern = (req.rulePattern() != null && !req.rulePattern().isBlank())
                    ? req.rulePattern().trim()
                    : extractMerchantPattern(tx.getDescription());
            if (!pattern.isBlank()) {
                categorisationService.createRule(new UpsertRuleRequest(
                        target.getId(), RuleMatchField.ANY, RuleMatchType.CONTAINS, pattern, 10, true));
                categorisationService.reapplyRulesToUnlockedTransactions();
            }
        }
        return TransactionDto.from(tx);
    }

    public static String extractMerchantPattern(String description) {
        if (description == null) {
            return "";
        }
        String stripped = description.trim();
        if (stripped.regionMatches(true, 0, "(Pending)", 0, "(Pending)".length())) {
            stripped = stripped.substring("(Pending)".length()).trim();
        }
        return CARD_TAG.matcher(stripped).replaceAll("").trim();
    }
}
