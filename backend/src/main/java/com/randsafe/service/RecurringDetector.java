package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.CategoryRule;
import com.randsafe.domain.EntryType;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CategoryRuleRepository;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Strictly flags ONLY confirmed digital subscriptions (Netflix, YouTube, Uber One, Google Gemini,
 * Spotify, Apple/iCloud, etc.) as recurring. Never guesses subscriptions from generic spending
 * frequency (so fast food like KFC or occasional retail can never be flagged as a subscription).
 */
@Service
public class RecurringDetector {

    public record BrandMapping(String matchToken, String displayName, String searchKeyword) {}

    private static final List<BrandMapping> KNOWN_DIGITAL_SUBSCRIPTIONS = List.of(
            new BrandMapping("YOUTUBE", "YouTube", "YOUTUBE"),
            new BrandMapping("GEMINI", "Google Gemini", "GEMINI"),
            new BrandMapping("GOOGLE ONE", "Google One", "GOOGLE"),
            new BrandMapping("GOOGLE*ONE", "Google One", "GOOGLE"),
            new BrandMapping("GOOGLE *GOOGLE", "Google One", "GOOGLE"),
            new BrandMapping("GOOGLE STORAGE", "Google One", "GOOGLE"),
            new BrandMapping("GOOGLE PLAY", "Google Play", "GOOGLE PLAY"),
            new BrandMapping("NETFLIX", "Netflix", "NETFLIX"),
            new BrandMapping("UBER ONE", "Uber One", "UBER"),
            new BrandMapping("UBER *ONE", "Uber One", "UBER"),
            new BrandMapping("UBER PASS", "Uber One", "UBER"),
            new BrandMapping("UBER *PASS", "Uber One", "UBER"),
            new BrandMapping("SPOTIFY", "Spotify", "SPOTIFY"),
            new BrandMapping("ICLOUD", "iCloud+", "ICLOUD"),
            new BrandMapping("APPLE.COM/BILL", "Apple", "APPLE.COM"),
            new BrandMapping("SHOWMAX", "Showmax", "SHOWMAX"),
            new BrandMapping("DISNEY", "Disney+", "DISNEY"),
            new BrandMapping("PRIME VIDEO", "Prime Video", "PRIME"),
            new BrandMapping("AMAZON PRIME", "Amazon Prime", "AMAZON"),
            new BrandMapping("CHATGPT", "ChatGPT", "CHATGPT"),
            new BrandMapping("OPENAI", "OpenAI", "OPENAI"),
            new BrandMapping("CLAUDE", "Claude", "CLAUDE"),
            new BrandMapping("ANTHROPIC", "Claude", "ANTHROPIC"),
            new BrandMapping("CANVA", "Canva", "CANVA"),
            new BrandMapping("MICROSOFT 365", "Microsoft 365", "MICROSOFT"),
            new BrandMapping("ADOBE", "Adobe", "ADOBE"),
            new BrandMapping("GITHUB", "GitHub", "GITHUB"),
            new BrandMapping("DROPBOX", "Dropbox", "DROPBOX"),
            new BrandMapping("AUDIBLE", "Audible", "AUDIBLE"),
            new BrandMapping("PLAYSTATION PLUS", "PlayStation Plus", "PLAYSTATION"),
            new BrandMapping("XBOX GAME PASS", "Xbox Game Pass", "XBOX"));

    private final BankTransactionRepository txRepo;
    private final CategoryRuleRepository ruleRepo;
    private final RuleMatcher ruleMatcher;

    public RecurringDetector(
            BankTransactionRepository txRepo,
            CategoryRuleRepository ruleRepo,
            RuleMatcher ruleMatcher) {
        this.txRepo = txRepo;
        this.ruleRepo = ruleRepo;
        this.ruleMatcher = ruleMatcher;
    }

    /**
     * Sets recurring=true ONLY for confirmed digital subscriptions in the "subscriptions" category,
     * and resets recurring=false on every non-subscription transaction (scrubbing any legacy false flags
     * like KFC or non-subscription retail).
     */
    @Transactional
    public int detectAndFlagRecurring() {
        List<BankTransaction> all = txRepo.findAll();
        List<CategoryRule> subscriptionRules = ruleRepo.findByActiveTrueOrderByPriorityAscIdAsc().stream()
                .filter(r -> "subscriptions".equals(r.getCategory().getSlug()))
                .toList();

        int changed = 0;
        for (BankTransaction tx : all) {
            boolean isConfirmedSub = tx.getEntryType() == EntryType.EXPENSE
                    && tx.getAmountCents() < 0
                    && "subscriptions".equals(tx.getCategory().getSlug())
                    && (tx.isCategoryLocked()
                            || matchesKnownSubscription(tx.getDescription(), tx.getOriginalDescription())
                            || matchesAnyRule(tx, subscriptionRules));

            if (tx.isRecurring() != isConfirmedSub) {
                tx.markRecurring(isConfirmedSub);
                txRepo.save(tx);
                changed++;
            }
        }
        return changed;
    }

    public static boolean matchesKnownSubscription(String desc, String origDesc) {
        return findBrandMapping(desc, origDesc) != null;
    }

    public static BrandMapping findBrandMapping(String desc, String origDesc) {
        String combined = ((desc == null ? "" : desc) + " " + (origDesc == null ? "" : origDesc))
                .toUpperCase(Locale.ROOT);
        for (BrandMapping m : KNOWN_DIGITAL_SUBSCRIPTIONS) {
            if (combined.contains(m.matchToken())) {
                return m;
            }
        }
        return null;
    }

    public static String canonicalSubscriptionName(String desc, String origDesc) {
        BrandMapping mapping = findBrandMapping(desc, origDesc);
        if (mapping != null) {
            return mapping.displayName();
        }
        return AiCategorisationService.sanitizeMerchant(desc);
    }

    public static String subscriptionSearchKeyword(String desc, String origDesc) {
        BrandMapping mapping = findBrandMapping(desc, origDesc);
        if (mapping != null) {
            return mapping.searchKeyword();
        }
        return AiCategorisationService.sanitizeMerchant(desc);
    }

    private boolean matchesAnyRule(BankTransaction tx, List<CategoryRule> rules) {
        for (CategoryRule rule : rules) {
            if (ruleMatcher.matches(rule, tx.getDescription(), tx.getOriginalDescription())) {
                return true;
            }
        }
        return false;
    }
}
