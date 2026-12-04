package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.Category;
import com.randsafe.domain.CategoryRule;
import com.randsafe.domain.EntryType;
import com.randsafe.domain.RuleMatchField;
import com.randsafe.domain.RuleMatchType;
import com.randsafe.domain.SpendingGroup;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CategoryRuleRepository;
import com.randsafe.web.dto.AiOrganiseResponse;
import com.randsafe.web.dto.AiOrganiseResponse.OrganisedMerchant;
import com.randsafe.web.dto.ReapplyRulesResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class AiCategorisationService {

    private static final Logger log = LoggerFactory.getLogger(AiCategorisationService.class);
    private static final int AI_RULE_PRIORITY = 40;
    private static final double MIN_CONFIDENCE = 0.72;
    private static final int MAX_MERCHANTS_PER_BATCH = 60;

    private static final Pattern CARD_SUFFIX = Pattern.compile("\\s*\\(Card\\s+\\d+\\)\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern PENDING_PREFIX = Pattern.compile("^\\(Pending\\)\\s*", Pattern.CASE_INSENSITIVE);
    private static final Pattern LONG_DIGITS = Pattern.compile("\\b\\d{4,}\\b");

    private static final Map<String, String> SA_MERCHANT_HEURISTICS = Map.ofEntries(
            Map.entry("DEBONAIRS", "takeaways-dining"),
            Map.entry("STEERS", "takeaways-dining"),
            Map.entry("CHICKEN LICKEN", "takeaways-dining"),
            Map.entry("PEDROS", "takeaways-dining"),
            Map.entry("GALITOS", "takeaways-dining"),
            Map.entry("MOCHACHOS", "takeaways-dining"),
            Map.entry("HUNGRY LION", "takeaways-dining"),
            Map.entry("ROMAN", "takeaways-dining"),
            Map.entry("MR D", "takeaways-dining"),
            Map.entry("SPUR", "takeaways-dining"),
            Map.entry("WIMPY", "takeaways-dining"),
            Map.entry("KAUAI", "takeaways-dining"),
            Map.entry("VIDA E", "takeaways-dining"),
            Map.entry("STARBUCKS", "takeaways-dining"),
            Map.entry("ROCOMAMAS", "takeaways-dining"),
            Map.entry("BURGER KING", "takeaways-dining"),
            Map.entry("FOOD LOVER", "groceries"),
            Map.entry("BOXER", "groceries"),
            Map.entry("USAVE", "groceries"),
            Map.entry("ENGEN", "transport"),
            Map.entry("SHELL", "transport"),
            Map.entry("TOTALENERGIES", "transport"),
            Map.entry("SASOL", "transport"),
            Map.entry("ASTRON", "transport"),
            Map.entry("BOLT", "transport"),
            Map.entry("GAUTRAIN", "transport"),
            Map.entry("CLICKS", "shopping-personal"),
            Map.entry("DIS-CHEM", "shopping-personal"),
            Map.entry("DISCHEM", "shopping-personal"),
            Map.entry("TAKEALOT", "shopping-personal"),
            Map.entry("SUPERBALIST", "shopping-personal"),
            Map.entry("MR PRICE", "shopping-personal"),
            Map.entry("MRP ", "shopping-personal"),
            Map.entry("ACKERMANS", "shopping-personal"),
            Map.entry("PEP ", "shopping-personal"),
            Map.entry("COTTON ON", "shopping-personal"),
            Map.entry("SPORTSCENE", "shopping-personal"),
            Map.entry("SHEIN", "shopping-personal"),
            Map.entry("MAKRO", "shopping-personal"),
            Map.entry("VODACOM", "data-airtime"),
            Map.entry("MTN", "data-airtime"),
            Map.entry("TELKOM", "data-airtime"),
            Map.entry("CELL C", "data-airtime"),
            Map.entry("RAIN ", "data-airtime"),
            Map.entry("UBER ONE", "subscriptions"),
            Map.entry("UBER PASS", "subscriptions"),
            Map.entry("SPOTIFY", "subscriptions"),
            Map.entry("YOUTUBE", "subscriptions"),
            Map.entry("GOOGLE *YOUTUBE", "subscriptions"),
            Map.entry("GOOGLE ONE", "subscriptions"),
            Map.entry("GOOGLE *GOOGLE", "subscriptions"),
            Map.entry("GOOGLE STORAGE", "subscriptions"),
            Map.entry("GOOGLE PLAY", "subscriptions"),
            Map.entry("GEMINI", "subscriptions"),
            Map.entry("ICLOUD", "subscriptions"),
            Map.entry("APPLE.COM", "subscriptions"),
            Map.entry("SHOWMAX", "subscriptions"),
            Map.entry("DISNEY", "subscriptions"),
            Map.entry("NETFLIX", "subscriptions"),
            Map.entry("PRIME VIDEO", "subscriptions"),
            Map.entry("AMAZON PRIME", "subscriptions"),
            Map.entry("CANVA", "subscriptions"),
            Map.entry("CHATGPT", "subscriptions"),
            Map.entry("OPENAI", "subscriptions"),
            Map.entry("PLAYSTATION", "entertainment"),
            Map.entry("STEAM", "entertainment"),
            Map.entry("STER-KINEKOR", "entertainment"),
            Map.entry("NU METRO", "entertainment"),
            Map.entry("VAN SCHAIK", "education"),
            Map.entry("PNA ", "education"),
            Map.entry("NSFAS", "income-allowance"));

    private final BankTransactionRepository txRepo;
    private final CategoryRepository categoryRepo;
    private final CategoryRuleRepository ruleRepo;
    private final CategorisationService categorisationService;
    private final RecurringDetector recurringDetector;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String geminiApiKey;
    private final String geminiModel;

    public AiCategorisationService(
            BankTransactionRepository txRepo,
            CategoryRepository categoryRepo,
            CategoryRuleRepository ruleRepo,
            CategorisationService categorisationService,
            RecurringDetector recurringDetector,
            ObjectMapper objectMapper,
            @Value("${randsafe.gemini.api-key:}") String geminiApiKey,
            @Value("${randsafe.gemini.model:gemini-2.5-flash}") String geminiModel,
            @Value("${randsafe.gemini.base-url:https://generativelanguage.googleapis.com}") String geminiBaseUrl) {
        this.txRepo = txRepo;
        this.categoryRepo = categoryRepo;
        this.ruleRepo = ruleRepo;
        this.categorisationService = categorisationService;
        this.recurringDetector = recurringDetector;
        this.objectMapper = objectMapper;
        this.geminiApiKey = geminiApiKey == null ? "" : geminiApiKey.trim();
        this.geminiModel = geminiModel;
        this.restClient = RestClient.builder().baseUrl(geminiBaseUrl).build();
    }

    @Transactional
    public AiOrganiseResponse organiseUncategorised() {
        List<BankTransaction> unlocked = txRepo.findByCategoryLockedFalse();
        Map<String, Category> bySlug = categoryRepo.findAll().stream()
                .collect(Collectors.toMap(Category::getSlug, Function.identity()));

        // Group unlocked expense & income transactions by sanitized merchant name
        Map<String, MerchantCandidate> byMerchant = new LinkedHashMap<>();
        for (BankTransaction tx : unlocked) {
            if (tx.getEntryType() != EntryType.EXPENSE && tx.getEntryType() != EntryType.INCOME) {
                continue;
            }
            String merchant = sanitizeMerchant(tx.getDescription());
            if (merchant.length() < 3) {
                continue;
            }
            String key = tx.getEntryType().name() + "::" + merchant.toUpperCase(Locale.ROOT);
            MerchantCandidate existing = byMerchant.get(key);
            if (existing == null) {
                byMerchant.put(key, new MerchantCandidate(
                        merchant,
                        tx.getEntryType(),
                        tx.getBankCategory() == null ? "" : tx.getBankCategory(),
                        tx.getCategory().getSlug(),
                        1,
                        Math.abs(tx.getAmountCents())));
            } else {
                byMerchant.put(key, existing.add(Math.abs(tx.getAmountCents())));
            }
        }

        // Prioritise "other" and highest-frequency / highest-value unlocked merchants
        List<MerchantCandidate> candidates = byMerchant.values().stream()
                .sorted(Comparator
                        .comparing((MerchantCandidate m) -> !"other".equals(m.currentSlug()))
                        .thenComparing(Comparator.comparingInt(MerchantCandidate::count).reversed())
                        .thenComparing(Comparator.comparingLong(MerchantCandidate::totalAbsCents).reversed()))
                .limit(MAX_MERCHANTS_PER_BATCH)
                .toList();

        if (candidates.isEmpty()) {
            return new AiOrganiseResponse("LOCAL_HEURISTIC", "sa-rules-v1", 0, 0, 0, List.of());
        }

        String provider;
        String modelUsed;
        List<AiSuggestion> suggestions;

        if (!geminiApiKey.isBlank()) {
            List<AiSuggestion> aiResult = callGemini(candidates);
            if (aiResult != null) {
                provider = "GEMINI_FREE_TIER";
                modelUsed = geminiModel;
                suggestions = aiResult;
            } else {
                provider = "LOCAL_HEURISTIC";
                modelUsed = "sa-rules-v1";
                suggestions = applyLocalHeuristics(candidates);
            }
        } else {
            provider = "LOCAL_HEURISTIC";
            modelUsed = "sa-rules-v1";
            suggestions = applyLocalHeuristics(candidates);
        }

        Map<String, MerchantCandidate> candidateByNameUpper = candidates.stream()
                .collect(Collectors.toMap(
                        c -> c.merchant().toUpperCase(Locale.ROOT),
                        Function.identity(),
                        (a, b) -> a));

        Set<String> existingPatterns = ruleRepo.findAll().stream()
                .map(r -> r.getPattern().trim().toUpperCase(Locale.ROOT))
                .collect(Collectors.toSet());

        int rulesCreated = 0;
        List<OrganisedMerchant> changes = new ArrayList<>();

        for (AiSuggestion s : suggestions) {
            if (s.confidence() < MIN_CONFIDENCE || s.merchant() == null || s.categorySlug() == null) {
                continue;
            }
            Category target = bySlug.get(s.categorySlug().trim().toLowerCase(Locale.ROOT));
            MerchantCandidate cand = candidateByNameUpper.get(s.merchant().trim().toUpperCase(Locale.ROOT));
            if (target == null || cand == null) {
                continue;
            }
            if (target.getSlug().equals(cand.currentSlug())) {
                continue;
            }
            // Enforce directional safety: INCOME rules may only map to INCOME / PASS_THROUGH / SAVINGS_TRANSFER
            if (cand.entryType() == EntryType.INCOME) {
                SpendingGroup g = target.getSpendingGroup();
                if (g != SpendingGroup.INCOME && g != SpendingGroup.PASS_THROUGH && g != SpendingGroup.SAVINGS_TRANSFER) {
                    continue;
                }
            }

            String upperPattern = cand.merchant().toUpperCase(Locale.ROOT);
            if (!existingPatterns.contains(upperPattern)) {
                ruleRepo.save(new CategoryRule(
                        target,
                        RuleMatchField.ANY,
                        RuleMatchType.CONTAINS,
                        cand.merchant(),
                        AI_RULE_PRIORITY,
                        true,
                        Instant.now()));
                existingPatterns.add(upperPattern);
                rulesCreated++;
            }

            changes.add(new OrganisedMerchant(
                    cand.merchant(),
                    target.getSlug(),
                    target.getName(),
                    cand.count(),
                    s.reason() == null ? "" : s.reason()));
        }

        ReapplyRulesResponse reapply = categorisationService.reapplyRulesToUnlockedTransactions();
        recurringDetector.detectAndFlagRecurring();

        return new AiOrganiseResponse(
                provider,
                modelUsed,
                candidates.size(),
                rulesCreated,
                reapply.updatedTransactions(),
                changes);
    }

    private List<AiSuggestion> callGemini(List<MerchantCandidate> candidates) {
        try {
            List<Map<String, Object>> payload = candidates.stream()
                    .map(c -> Map.<String, Object>of(
                            "merchant", c.merchant(),
                            "direction", c.entryType().name(),
                            "bankHint", c.bankCategory(),
                            "currentSlug", c.currentSlug(),
                            "count", c.count()))
                    .toList();

            String itemsJson = objectMapper.writeValueAsString(payload);
            String prompt = """
                    You organise South African Capitec bank merchants into Randsafe budget categories.
                    Valid categorySlug values:
                    - groceries (supermarkets, food staples: Checkers, Pick n Pay, Shoprite, Woolworths, Spar, Boxer)
                    - takeaways-dining (fast food, restaurants, coffee, Uber Eats, Mr D, KFC, Debonairs, Steers)
                    - transport (fuel, Uber/Bolt rides, Gautrain, taxis, parking)
                    - data-airtime (Vodacom, MTN, Telkom, Cell C, Rain, airtime/data bundles)
                    - subscriptions (Netflix, Spotify, Apple, YouTube, Disney, Showmax, cloud/app memberships)
                    - education (university fees, textbooks, stationery, PNA, Van Schaik)
                    - shopping-personal (clothing, pharmacy, Clicks, Dis-Chem, Takealot, toiletries, electronics)
                    - entertainment (movies, gaming, Steam, PlayStation, events, betting)
                    - cash-withdrawal (ATM withdrawals, cash at till)
                    - reimbursements (peer-to-peer transfers to/from friends, PayShap repayments, pass-through money)
                    - income-allowance (allowance, salary, bursary, NSFAS)
                    - other (genuinely ambiguous merchants)

                    Rules:
                    - For direction="INCOME", ONLY choose "income-allowance" or "reimbursements". Keep allowance/salary as "income-allowance".
                    - Only suggest a change when confident (>= 0.75). Leave ambiguous person names alone unless clearly a peer repayment.
                    - Return STRICT JSON array of objects: [{"merchant": string, "categorySlug": string, "confidence": number, "reason": string}]
                    - Only include entries whose categorySlug differs from currentSlug.

                    MERCHANTS:
                    """ + itemsJson;

            Map<String, Object> body = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                    "generationConfig", Map.of(
                            "responseMimeType", "application/json",
                            "temperature", 0.1));

            String raw = restClient.post()
                    .uri("/v1beta/models/{model}:generateContent?key={key}", geminiModel, geminiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);

            if (raw == null || raw.isBlank()) {
                return null;
            }
            JsonNode root = objectMapper.readTree(raw);
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asString("");
            if (text.isBlank()) {
                return null;
            }
            JsonNode arr = objectMapper.readTree(text);
            if (!arr.isArray()) {
                return null;
            }
            List<AiSuggestion> parsed = new ArrayList<>();
            for (JsonNode item : arr) {
                parsed.add(new AiSuggestion(
                        item.path("merchant").asString(""),
                        item.path("categorySlug").asString(""),
                        item.path("confidence").asDouble(0.0),
                        item.path("reason").asString("")));
            }
            return parsed;
        } catch (Exception ex) {
            log.warn("Gemini category organisation failed, falling back to SA heuristics: {}", ex.getMessage());
            return null;
        }
    }

    private List<AiSuggestion> applyLocalHeuristics(List<MerchantCandidate> candidates) {
        List<AiSuggestion> out = new ArrayList<>();
        for (MerchantCandidate c : candidates) {
            String upper = c.merchant().toUpperCase(Locale.ROOT);
            for (Map.Entry<String, String> entry : SA_MERCHANT_HEURISTICS.entrySet()) {
                if (upper.contains(entry.getKey())) {
                    out.add(new AiSuggestion(
                            c.merchant(),
                            entry.getValue(),
                            0.90,
                            "Matched South African merchant pattern"));
                    break;
                }
            }
        }
        return out;
    }

    static String sanitizeMerchant(String raw) {
        if (raw == null) {
            return "";
        }
        String s = PENDING_PREFIX.matcher(raw.trim()).replaceFirst("");
        s = CARD_SUFFIX.matcher(s).replaceFirst("");
        s = LONG_DIGITS.matcher(s).replaceAll("");
        return s.replaceAll("\\s+", " ").trim();
    }

    private record MerchantCandidate(
            String merchant,
            EntryType entryType,
            String bankCategory,
            String currentSlug,
            int count,
            long totalAbsCents) {

        MerchantCandidate add(long absCents) {
            return new MerchantCandidate(
                    merchant, entryType, bankCategory, currentSlug, count + 1, totalAbsCents + absCents);
        }
    }

    private record AiSuggestion(
            String merchant,
            String categorySlug,
            double confidence,
            String reason) {}
}
