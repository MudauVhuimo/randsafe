package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.Category;
import com.randsafe.domain.CategoryRule;
import com.randsafe.domain.EntryType;
import com.randsafe.domain.RuleMatchType;
import com.randsafe.domain.SpendingGroup;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CategoryRuleRepository;
import com.randsafe.repository.CoachInsightCacheRepository;
import com.randsafe.web.dto.CategoryDto;
import com.randsafe.web.dto.CategoryRuleDto;
import com.randsafe.web.dto.ReapplyRulesResponse;
import com.randsafe.web.dto.UpsertRuleRequest;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategorisationService {

    private static final Set<String> RETAIL_BANK_CATEGORIES = Set.of(
            "groceries",
            "takeaways",
            "restaurants",
            "food",
            "fuel",
            "public transport",
            "other transport",
            "transport",
            "cellphone",
            "internet",
            "telephone",
            "communication",
            "digital subscriptions",
            "education",
            "clothing & shoes",
            "online store",
            "furniture & appliances",
            "home maintenance",
            "movies",
            "software/games",
            "betting/lottery",
            "holiday",
            "entertainment",
            "cash withdrawal",
            "cash",
            "fees");

    private static final List<String> OUTGOING_P2P_MARKERS = List.of(
            "BANKING APP PAYMENT",
            "BANKING APP IMMEDIATE",
            "IMMEDIATE PAYMENT",
            "PAYSHAP",
            "SEND CASH",
            "CASH SENT",
            "BANKING APP CASH",
            "CAPITEC TO CAPITEC",
            "CELLPHONE PAYMENT",
            "EFT PAYMENT",
            "PAYMENT TO:");

    private static final List<String> NON_P2P_GUARDS = List.of(
            "(CARD ",
            "POS PURCHASE",
            "CARD PURCHASE",
            "ONLINE PURCHASE",
            "ATM ",
            "RENT",
            "RESIDENCE",
            "UNIVERSITY",
            "TUITION",
            "ELECTRICITY",
            "PREPAID");

    private final CategoryRepository categories;
    private final CategoryRuleRepository rules;
    private final BankTransactionRepository transactions;
    private final CoachInsightCacheRepository coachCache;
    private final RuleMatcher matcher;
    private final BankCategoryMapper fallbackMapper;

    public CategorisationService(
            CategoryRepository categories,
            CategoryRuleRepository rules,
            BankTransactionRepository transactions,
            CoachInsightCacheRepository coachCache,
            RuleMatcher matcher,
            BankCategoryMapper fallbackMapper) {
        this.categories = categories;
        this.rules = rules;
        this.transactions = transactions;
        this.coachCache = coachCache;
        this.matcher = matcher;
        this.fallbackMapper = fallbackMapper;
    }

    @Transactional(readOnly = true)
    public List<CategoryDto> listCategories() {
        return categories.findAllByOrderByIdAsc().stream().map(CategoryDto::from).toList();
    }

    @Transactional(readOnly = true)
    public List<CategoryRuleDto> listRules() {
        return rules.findAllByOrderByPriorityAscIdAsc().stream().map(CategoryRuleDto::from).toList();
    }

    @Transactional
    public CategoryRuleDto createRule(UpsertRuleRequest req) {
        assertValidPattern(req.matchType(), req.pattern());
        Category target = requireCategory(req.categoryId());
        int priority = req.priority() == null ? 10 : req.priority();
        boolean active = req.active() == null || req.active();

        CategoryRule created = new CategoryRule(
                target, req.matchField(), req.matchType(), req.pattern().trim(), priority, active, Instant.now());
        return CategoryRuleDto.from(rules.save(created));
    }

    @Transactional
    public CategoryRuleDto updateRule(Long id, UpsertRuleRequest req) {
        assertValidPattern(req.matchType(), req.pattern());
        CategoryRule rule = rules.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Rule not found: " + id));
        Category target = requireCategory(req.categoryId());

        rule.update(
                target,
                req.matchField(),
                req.matchType(),
                req.pattern().trim(),
                req.priority() == null ? rule.getPriority() : req.priority(),
                req.active() == null ? rule.isActive() : req.active());
        return CategoryRuleDto.from(rules.save(rule));
    }

    @Transactional
    public void deleteRule(Long id) {
        if (!rules.existsById(id)) {
            throw new NoSuchElementException("Rule not found: " + id);
        }
        rules.deleteById(id);
    }

    @Transactional
    public ReapplyRulesResponse reapplyRulesToUnlockedTransactions() {
        List<CategoryRule> activeRules = rules.findByActiveTrueOrderByPriorityAscIdAsc();
        Map<String, Category> bySlug = categories.findAll().stream()
                .collect(Collectors.toMap(Category::getSlug, Function.identity()));
        List<BankTransaction> unlocked = transactions.findByCategoryLockedFalse();

        int changed = 0;
        for (BankTransaction tx : unlocked) {
            Category next = resolve(
                    tx.getEntryType(),
                    tx.getDescription(),
                    tx.getOriginalDescription(),
                    tx.getBankCategory(),
                    tx.getBankParentCategory(),
                    activeRules,
                    bySlug);
            if (!next.getId().equals(tx.getCategory().getId())) {
                tx.setCategory(next, false);
                transactions.save(tx);
                changed++;
            }
        }
        if (changed > 0) {
            coachCache.deleteAll();
        }
        return new ReapplyRulesResponse(unlocked.size(), changed);
    }

    public boolean matchesAnyIncomeRule(BankTransaction tx, List<CategoryRule> activeRules) {
        for (CategoryRule rule : activeRules) {
            SpendingGroup targetGroup = rule.getCategory().getSpendingGroup();
            boolean allowedForIncome = targetGroup == SpendingGroup.INCOME
                    || targetGroup == SpendingGroup.EXTRA_INCOME
                    || targetGroup == SpendingGroup.PASS_THROUGH
                    || targetGroup == SpendingGroup.SAVINGS_TRANSFER;
            if (allowedForIncome && matcher.matches(rule, tx.getDescription(), tx.getOriginalDescription())) {
                return true;
            }
        }
        return false;
    }

    public Category resolve(
            EntryType type,
            String desc,
            String origDesc,
            String bankCat,
            String bankParentCat,
            List<CategoryRule> activeRules,
            Map<String, Category> bySlug) {
        if (type == EntryType.INCOME) {
            for (CategoryRule rule : activeRules) {
                SpendingGroup targetGroup = rule.getCategory().getSpendingGroup();
                boolean allowedForIncome = targetGroup == SpendingGroup.INCOME
                        || targetGroup == SpendingGroup.PASS_THROUGH
                        || targetGroup == SpendingGroup.SAVINGS_TRANSFER;
                if (allowedForIncome && matcher.matches(rule, desc, origDesc)) {
                    return rule.getCategory();
                }
            }
            String slug = fallbackMapper.resolveFallbackSlug(type, bankCat, bankParentCat);
            return bySlug.getOrDefault(slug, bySlug.get("income-allowance"));
        }
        if (type != EntryType.EXPENSE) {
            String slug = fallbackMapper.resolveFallbackSlug(type, bankCat, bankParentCat);
            return bySlug.getOrDefault(slug, bySlug.get("other"));
        }
        for (CategoryRule rule : activeRules) {
            if (matcher.matches(rule, desc, origDesc)) {
                return rule.getCategory();
            }
        }
        // Auto-group outgoing Capitec / PayShap person-to-person transfers into Transfers & Lending (PASS_THROUGH)
        if (isOutgoingPeerTransfer(desc, origDesc, bankCat, bankParentCat)) {
            Category transfers = bySlug.get("reimbursements");
            if (transfers != null) {
                return transfers;
            }
        }
        String slug = fallbackMapper.resolveFallbackSlug(type, bankCat, bankParentCat);
        return bySlug.getOrDefault(slug, bySlug.get("other"));
    }

    public static boolean isOutgoingPeerTransfer(
            String desc, String origDesc, String bankCat, String bankParentCat) {
        String catLower = bankCat == null ? "" : bankCat.trim().toLowerCase(Locale.ROOT);
        String parentLower = bankParentCat == null ? "" : bankParentCat.trim().toLowerCase(Locale.ROOT);
        if (RETAIL_BANK_CATEGORIES.contains(catLower) || RETAIL_BANK_CATEGORIES.contains(parentLower)) {
            return false;
        }
        String combined = ((desc == null ? "" : desc) + " " + (origDesc == null ? "" : origDesc))
                .toUpperCase(Locale.ROOT);
        for (String guard : NON_P2P_GUARDS) {
            if (combined.contains(guard)) {
                return false;
            }
        }
        for (String marker : OUTGOING_P2P_MARKERS) {
            if (combined.contains(marker)) {
                return true;
            }
        }
        return false;
    }

    private Category requireCategory(Long categoryId) {
        return categories.findById(categoryId)
                .orElseThrow(() -> new NoSuchElementException("Category not found: " + categoryId));
    }

    private void assertValidPattern(RuleMatchType matchType, String pattern) {
        if (pattern == null || pattern.isBlank()) {
            throw new IllegalArgumentException("Pattern must not be blank.");
        }
        if (matchType == RuleMatchType.REGEX) {
            try {
                Pattern.compile(pattern.trim());
            } catch (PatternSyntaxException ex) {
                throw new IllegalArgumentException("Invalid regex pattern: " + ex.getDescription(), ex);
            }
        }
    }
}
