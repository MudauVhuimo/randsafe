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
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategorisationService {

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
        String slug = fallbackMapper.resolveFallbackSlug(type, bankCat, bankParentCat);
        return bySlug.getOrDefault(slug, bySlug.get("other"));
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
