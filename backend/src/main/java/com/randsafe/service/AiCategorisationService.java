package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.Category;
import com.randsafe.domain.CategoryRule;
import com.randsafe.domain.DisplayNameSource;
import com.randsafe.domain.EntryType;
import com.randsafe.domain.RuleMatchField;
import com.randsafe.domain.RuleMatchType;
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
            Map.entry("UBER *ONE", "subscriptions"),
            Map.entry("UBER PASS", "subscriptions"),
            Map.entry("UBER *PASS", "subscriptions"),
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
            Map.entry("CLAUDE", "subscriptions"),
            Map.entry("ANTHROPIC", "subscriptions"),
            Map.entry("PLAYSTATION", "entertainment"),
            Map.entry("STEAM", "entertainment"),
            Map.entry("STER-KINEKOR", "entertainment"),
            Map.entry("NU METRO", "entertainment"),
            Map.entry("VAN SCHAIK", "education"),
            Map.entry("PNA ", "education"));

    private final BankTransactionRepository txRepo;
    private final CategoryRepository categoryRepo;
    private final CategoryRuleRepository ruleRepo;
    private final CategorisationService categorisationService;
    private final AllowanceDetector allowanceDetector;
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
            AllowanceDetector allowanceDetector,
            RecurringDetector recurringDetector,
            ObjectMapper objectMapper,
            @Value("${randsafe.gemini.api-key:}") String geminiApiKey,
            @Value("${randsafe.gemini.model:gemini-2.5-flash}") String geminiModel,
            @Value("${randsafe.gemini.base-url:https://generativelanguage.googleapis.com}") String geminiBaseUrl) {
        this.txRepo = txRepo;
        this.categoryRepo = categoryRepo;
        this.ruleRepo = ruleRepo;
        this.categorisationService = categorisationService;
        this.allowanceDetector = allowanceDetector;
        this.recurringDetector = recurringDetector;
        this.objectMapper = objectMapper;
        this.geminiApiKey = geminiApiKey == null ? "" : geminiApiKey.trim();
        this.geminiModel = geminiModel;
        this.restClient = RestClient.builder().baseUrl(geminiBaseUrl).build();
    }

    public boolean isGeminiConfigured() {
        return !geminiApiKey.isBlank();
    }

    @Transactional
    public AiOrganiseResponse organiseUncategorised() {
        AiOrganiseResponse res = runOrganise(true, false);
        cleanVerboseNamesWithAi();
        return res;
    }

    @Transactional
    public AiOrganiseResponse organiseUncategorisedAutomatically(boolean allowRemoteAi) {
        return runOrganise(allowRemoteAi, true);
    }

    private AiOrganiseResponse runOrganise(boolean allowRemoteAi, boolean onlyUncategorised) {
        List<BankTransaction> unlocked = txRepo.findByCategoryLockedFalse();
        Map<String, Category> bySlug = categoryRepo.findAll().stream()
                .collect(Collectors.toMap(Category::getSlug, Function.identity()));

        // Group unlocked expense merchants (skip INCOME and already-grouped Transfers & Lending
        // so AllowanceDetector & P2P transfer detection remain the source of truth)
        Map<String, MerchantCandidate> byMerchant = new LinkedHashMap<>();
        for (BankTransaction tx : unlocked) {
            if (tx.getEntryType() != EntryType.EXPENSE) {
                continue;
            }
            String currentSlug = tx.getCategory().getSlug();
            if ("reimbursements".equals(currentSlug)) {
                continue;
            }
            if (onlyUncategorised && !"other".equals(currentSlug)) {
                continue;
            }
            String merchant = sanitizeMerchant(tx.getDescription());
            if (merchant.length() < 3) {
                continue;
            }
            String key = merchant.toUpperCase(Locale.ROOT);
            MerchantCandidate existing = byMerchant.get(key);
            if (existing == null) {
                byMerchant.put(key, new MerchantCandidate(
                        merchant,
                        tx.getEntryType(),
                        tx.getBankCategory() == null ? "" : tx.getBankCategory(),
                        currentSlug,
                        1,
                        Math.abs(tx.getAmountCents())));
            } else {
                byMerchant.put(key, existing.add(Math.abs(tx.getAmountCents())));
            }
        }

        List<MerchantCandidate> candidates = byMerchant.values().stream()
                .sorted(Comparator
                        .comparing((MerchantCandidate m) -> !"other".equals(m.currentSlug()))
                        .thenComparing(Comparator.comparingInt(MerchantCandidate::count).reversed())
                        .thenComparing(Comparator.comparingLong(MerchantCandidate::totalAbsCents).reversed()))
                .limit(MAX_MERCHANTS_PER_BATCH)
                .toList();

        if (candidates.isEmpty()) {
            allowanceDetector.detectAndClassifyIncome();
            recurringDetector.detectAndFlagRecurring();
            return new AiOrganiseResponse("LOCAL_HEURISTIC", "sa-rules-v1", 0, 0, 0, List.of());
        }

        String provider;
        String modelUsed;
        List<AiSuggestion> suggestions;

        if (allowRemoteAi && !geminiApiKey.isBlank()) {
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
        Map<String, String> cleanNamesByMerchantUpper = new LinkedHashMap<>();

        for (AiSuggestion s : suggestions) {
            if (s.merchant() == null) {
                continue;
            }
            MerchantCandidate cand = candidateByNameUpper.get(s.merchant().trim().toUpperCase(Locale.ROOT));
            if (cand == null) {
                continue;
            }
            if (s.cleanName() != null && !s.cleanName().isBlank() && s.cleanName().trim().length() <= 36) {
                String cleaned = s.cleanName().trim();
                if (!cleaned.equalsIgnoreCase(cand.merchant()) && cand.merchant().length() > 18) {
                    cleanNamesByMerchantUpper.put(cand.merchant().toUpperCase(Locale.ROOT), cleaned);
                }
            }
            if (s.confidence() < MIN_CONFIDENCE || s.categorySlug() == null) {
                continue;
            }
            String targetSlug = s.categorySlug().trim().toLowerCase(Locale.ROOT);
            if ("income-allowance".equals(targetSlug)
                    || "extra-money".equals(targetSlug)
                    || "savings-transfers".equals(targetSlug)) {
                continue;
            }
            Category target = bySlug.get(targetSlug);
            if (target == null) {
                continue;
            }
            if (target.getSlug().equals(cand.currentSlug())) {
                continue;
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

        if (!cleanNamesByMerchantUpper.isEmpty()) {
            for (BankTransaction tx : unlocked) {
                String key = sanitizeMerchant(tx.getDescription()).toUpperCase(Locale.ROOT);
                String aiClean = cleanNamesByMerchantUpper.get(key);
                if (aiClean != null && tx.updateDisplayName(aiClean, DisplayNameSource.AI)) {
                    txRepo.save(tx);
                }
            }
        }

        ReapplyRulesResponse reapply = categorisationService.reapplyRulesToUnlockedTransactions();
        int incomeUpdated = allowanceDetector.detectAndClassifyIncome();
        recurringDetector.detectAndFlagRecurring();

        return new AiOrganiseResponse(
                provider,
                modelUsed,
                candidates.size(),
                rulesCreated,
                reapply.updatedTransactions() + incomeUpdated,
                changes);
    }

    /**
     * Universal AI display-name cleanup across ALL individual transactions (every category,
     * locked or unlocked) whose current name still came from RULE and remains verbose/cryptic.
     * Persists results with DisplayNameSource.AI so startup hygiene never overwrites them,
     * while never overwriting USER-renamed transactions.
     */
    @Transactional
    public int cleanVerboseNamesWithAi() {
        if (geminiApiKey.isBlank()) {
            return 0;
        }
        List<BankTransaction> all = txRepo.findAll();
        Map<String, List<BankTransaction>> byKey = new LinkedHashMap<>();
        Map<String, String> sampleCurrent = new LinkedHashMap<>();
        Map<String, String> sampleRaw = new LinkedHashMap<>();

        for (BankTransaction tx : all) {
            if (tx.getDisplayNameSource() != DisplayNameSource.RULE) {
                continue;
            }
            String current = tx.getDisplayName();
            if (!MerchantNameCleaner.needsAiNamingCleanup(current, tx.getDescription())) {
                continue;
            }
            String key = sanitizeMerchant(tx.getDescription()).toUpperCase(Locale.ROOT);
            if (key.length() < 3) {
                continue;
            }
            byKey.computeIfAbsent(key, k -> new ArrayList<>()).add(tx);
            sampleCurrent.putIfAbsent(key, current == null ? "" : current);
            sampleRaw.putIfAbsent(key, tx.getDescription());
        }

        if (byKey.isEmpty()) {
            return 0;
        }

        List<String> keys = byKey.entrySet().stream()
                .sorted(Comparator
                        .comparingInt((Map.Entry<String, List<BankTransaction>> e) -> e.getValue().size()).reversed()
                        .thenComparingInt(e -> -sampleCurrent.getOrDefault(e.getKey(), "").length()))
                .limit(80)
                .map(Map.Entry::getKey)
                .toList();

        Map<String, String> improved = callGeminiForDisplayNames(keys, sampleCurrent, sampleRaw);
        if (improved == null || improved.isEmpty()) {
            return 0;
        }

        int updated = 0;
        for (Map.Entry<String, String> entry : improved.entrySet()) {
            List<BankTransaction> matches = byKey.get(entry.getKey());
            if (matches == null) {
                continue;
            }
            String clean = entry.getValue();
            if (clean == null || clean.isBlank() || clean.length() > 36) {
                continue;
            }
            for (BankTransaction tx : matches) {
                if (tx.updateDisplayName(clean, DisplayNameSource.AI)) {
                    txRepo.save(tx);
                    updated++;
                }
            }
        }
        if (updated > 0) {
            log.info("Gemini AI display-name cleanup shortened {} individual transactions", updated);
        }
        return updated;
    }

    private Map<String, String> callGeminiForDisplayNames(
            List<String> keys,
            Map<String, String> sampleCurrent,
            Map<String, String> sampleRaw) {
        try {
            List<Map<String, String>> payload = keys.stream()
                    .map(k -> Map.of(
                            "key", k,
                            "currentName", sampleCurrent.getOrDefault(k, ""),
                            "rawDescription", sampleRaw.getOrDefault(k, "")))
                    .toList();

            String itemsJson = objectMapper.writeValueAsString(payload);
            String prompt = """
                    You clean overly long or cryptic South African Capitec bank transaction descriptions into short, scannable human merchant/counterparty names for a mobile finance feed.
                    Rules:
                    - Keep names crisp (2 to 24 characters) and immediately recognizable.
                    - Strip payment gateway prefixes (Yoco, PayFast, iKhokha, SnapScan, Zapper, Ozow), legal suffixes ((Pty) Ltd, CC), store numbers, city/suburb tails, and boilerplate ("POS Purchase", "Banking App Immediate Payment").
                    - For person-to-person transfers, preserve the recipient/sender's name clearly (e.g. "PayShap · Sipho" or "Transfer · Mom").
                    - NEVER merge distinct products from the same parent company (keep "Uber One", "Uber Eats", "Uber" separate; keep "Google One", "YouTube", "Google Gemini" separate).
                    - Only return entries where you meaningfully shorten or clarify "currentName".
                    - Return STRICT JSON array: [{"key": string, "cleanName": string}]

                    ITEMS:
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
                return Map.of();
            }
            JsonNode root = objectMapper.readTree(raw);
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asString("");
            if (text.isBlank()) {
                return Map.of();
            }
            JsonNode arr = objectMapper.readTree(text);
            if (!arr.isArray()) {
                return Map.of();
            }
            Map<String, String> out = new LinkedHashMap<>();
            for (JsonNode item : arr) {
                String k = item.path("key").asString("").trim().toUpperCase(Locale.ROOT);
                String c = item.path("cleanName").asString("").trim();
                if (!k.isEmpty() && !c.isEmpty() && c.length() <= 36) {
                    out.put(k, c);
                }
            }
            return out;
        } catch (Exception ex) {
            log.warn("Gemini display-name cleanup failed, keeping rule-cleaned names: {}", ex.getMessage());
            return Map.of();
        }
    }

    private List<AiSuggestion> callGemini(List<MerchantCandidate> candidates) {
        try {
            List<Map<String, Object>> payload = candidates.stream()
                    .map(c -> Map.<String, Object>of(
                            "merchant", c.merchant(),
                            "bankHint", c.bankCategory(),
                            "currentSlug", c.currentSlug(),
                            "count", c.count()))
                    .toList();

            String itemsJson = objectMapper.writeValueAsString(payload);
            String prompt = """
                    You organise South African Capitec bank expense merchants into Randsafe budget categories.
                    Valid categorySlug values:
                    - groceries (supermarkets, food staples: Checkers, Pick n Pay, Shoprite, Woolworths, Spar, Boxer, Usave)
                    - takeaways-dining (fast food, restaurants, coffee, Uber Eats, Mr D, KFC, Debonairs, Steers, Nandos)
                    - transport (fuel, Uber/Bolt rides, Gautrain, taxis, parking)
                    - data-airtime (Vodacom, MTN, Telkom, Cell C, Rain, airtime/data bundles)
                    - subscriptions (ONLY genuine recurring digital/software/streaming memberships: Netflix, Spotify, YouTube, Google One, Google Gemini, Uber One, Apple iCloud, Showmax, Disney+, ChatGPT, Canva. NEVER fast food, retail, or one-off payments!)
                    - education (university fees, textbooks, stationery, PNA, Van Schaik)
                    - shopping-personal (clothing, pharmacy, Clicks, Dis-Chem, Takealot, toiletries, electronics, barbers)
                    - entertainment (movies, gaming, Steam, PlayStation, events, betting)
                    - cash-withdrawal (ATM withdrawals, cash at till)
                    - reimbursements (person-to-person transfers, PayShap to individuals, lending to friends)
                    - other (genuinely ambiguous merchants)

                    Rules:
                    - Only suggest a category change when confident (>= 0.78).
                    - NEVER put food/retail shops into "subscriptions".
                    - Optional "cleanName": ONLY provide a concise human brand name when the merchant string is overly long (> 20 chars) or cryptic bank jargon; omit or leave empty if the name is already short and clear.
                    - Return STRICT JSON array of objects: [{"merchant": string, "categorySlug": string, "cleanName": string, "confidence": number, "reason": string}]
                    - Only include entries that need a category change OR a cleaner display name.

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
                        item.path("cleanName").asString(""),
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
                            "",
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
            String cleanName,
            double confidence,
            String reason) {}
}
