package com.randsafe.service;

import com.randsafe.domain.CoachInsightCache;
import com.randsafe.domain.ImportBatch;
import com.randsafe.repository.CoachInsightCacheRepository;
import com.randsafe.repository.ImportBatchRepository;
import com.randsafe.web.dto.AnalyticsSummaryResponse;
import com.randsafe.web.dto.CoachInsightResponse;
import com.randsafe.web.dto.SafeToSpendResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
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
public class CoachService {

    private static final Logger log = LoggerFactory.getLogger(CoachService.class);

    private final BudgetService budgetService;
    private final AnalyticsService analyticsService;
    private final CoachInsightCacheRepository cacheRepo;
    private final ImportBatchRepository importBatchRepo;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String geminiApiKey;
    private final String geminiModel;

    public CoachService(
            BudgetService budgetService,
            AnalyticsService analyticsService,
            CoachInsightCacheRepository cacheRepo,
            ImportBatchRepository importBatchRepo,
            ObjectMapper objectMapper,
            @Value("${randsafe.gemini.api-key:}") String geminiApiKey,
            @Value("${randsafe.gemini.model:gemini-2.5-flash}") String geminiModel,
            @Value("${randsafe.gemini.base-url:https://generativelanguage.googleapis.com}") String geminiBaseUrl) {
        this.budgetService = budgetService;
        this.analyticsService = analyticsService;
        this.cacheRepo = cacheRepo;
        this.importBatchRepo = importBatchRepo;
        this.objectMapper = objectMapper;
        this.geminiApiKey = geminiApiKey == null ? "" : geminiApiKey.trim();
        this.geminiModel = geminiModel;
        this.restClient = RestClient.builder().baseUrl(geminiBaseUrl).build();
    }

    @Transactional
    public CoachInsightResponse getInsights(String optionalCycleKey, boolean forceRefresh, LocalDate today) {
        SafeToSpendResponse dashboard = budgetService.computeSafeToSpend(optionalCycleKey, today);
        String cycleKey = dashboard.cycleKey();
        UUID latestBatchId = importBatchRepo.findAllByOrderByImportedAtDesc().stream()
                .findFirst()
                .map(ImportBatch::getId)
                .orElse(null);

        if (!forceRefresh) {
            Optional<CoachInsightCache> cached = cacheRepo.findFirstByCycleKeyOrderByCreatedAtDesc(cycleKey);
            if (cached.isPresent() && Objects.equals(cached.get().getImportBatchId(), latestBatchId)) {
                CoachPayload payload = parsePayload(cached.get().getPayloadJson());
                if (payload != null) {
                    return new CoachInsightResponse(
                            cycleKey,
                            cached.get().getProvider(),
                            cached.get().getModelName(),
                            true,
                            cached.get().getCreatedAt(),
                            payload.verdict(),
                            payload.moneyLeaks(),
                            payload.actionSteps(),
                            payload.paydayCashTip());
                }
            }
        }

        AnalyticsSummaryResponse analytics = analyticsService.buildSummary(cycleKey, 6, today);
        String provider;
        String modelUsed;
        CoachPayload payload;

        if (!geminiApiKey.isBlank()) {
            CoachPayload aiPayload = callGemini(dashboard, analytics);
            if (aiPayload != null) {
                provider = "GEMINI_FREE_TIER";
                modelUsed = geminiModel;
                payload = aiPayload;
            } else {
                provider = "LOCAL_FALLBACK";
                modelUsed = "deterministic-v1";
                payload = buildFallbackPayload(dashboard, analytics);
            }
        } else {
            provider = "LOCAL_FALLBACK";
            modelUsed = "deterministic-v1";
            payload = buildFallbackPayload(dashboard, analytics);
        }

        Instant now = Instant.now();
        String json = serializePayload(payload);
        cacheRepo.save(new CoachInsightCache(
                UUID.randomUUID(), cycleKey, latestBatchId, provider, modelUsed, json, now));

        return new CoachInsightResponse(
                cycleKey,
                provider,
                modelUsed,
                false,
                now,
                payload.verdict(),
                payload.moneyLeaks(),
                payload.actionSteps(),
                payload.paydayCashTip());
    }

    private CoachPayload callGemini(SafeToSpendResponse dash, AnalyticsSummaryResponse analytics) {
        try {
            String anonymisedContext = buildAnonymisedContextJson(dash, analytics);
            String prompt = """
                    You are Randsafe Coach, a blunt, practical South African student finance coach.
                    Analyze the anonymised ZAR spending metrics below and return STRICT JSON with keys:
                    - "verdict": string (1-2 punchy sentences on how this payday cycle is going)
                    - "moneyLeaks": array of 2-3 short strings calling out specific leaks in ZAR (R)
                    - "actionSteps": array of 2-3 concrete steps for the remaining days of this cycle
                    - "paydayCashTip": string (1-2 sentences reinforcing the Lock in Savings / Keep on Card / Withdraw Cash plan)
                    Use South African Rand (R) formatting. Do not invent numbers outside the provided JSON.

                    METRICS JSON:
                    """ + anonymisedContext;

            Map<String, Object> requestBody = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                    "generationConfig", Map.of(
                            "responseMimeType", "application/json",
                            "temperature", 0.35));

            String rawResponse = restClient.post()
                    .uri("/v1beta/models/{model}:generateContent?key={key}", geminiModel, geminiApiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(requestBody)
                    .retrieve()
                    .body(String.class);

            if (rawResponse == null || rawResponse.isBlank()) {
                return null;
            }

            JsonNode root = objectMapper.readTree(rawResponse);
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asString("");
            if (text.isBlank()) {
                return null;
            }
            return parsePayload(text);
        } catch (Exception ex) {
            log.warn("Gemini coach request failed, falling back to local coach: {}", ex.getMessage());
            return null;
        }
    }

    String buildAnonymisedContextJson(SafeToSpendResponse dash, AnalyticsSummaryResponse analytics) {
        Map<String, Object> ctx = new LinkedHashMap<>();
        ctx.put("cycleKey", dash.cycleKey());
        ctx.put("daysElapsed", dash.daysElapsed());
        ctx.put("daysRemaining", dash.daysRemaining());
        ctx.put("cycleIncomeZar", toZar(dash.cycleIncomeCents()));
        ctx.put("extraIncomeZar", toZar(dash.extraIncomeCents()));
        ctx.put("rollingEssentialBaselineZar", toZar(dash.rollingEssentialBaselineCents()));
        ctx.put("savingsIntensity", dash.savingsIntensity().name());
        ctx.put("autoSaveTargetZar", toZar(dash.autoSaveTargetCents()));
        ctx.put("actualSavedZar", toZar(dash.actualSavedCents()));
        ctx.put("totalSpentZar", toZar(dash.totalSpentCents()));
        ctx.put("essentialSpentZar", toZar(dash.essentialSpentCents()));
        ctx.put("wantsSpentZar", toZar(dash.wantsSpentCents()));
        ctx.put("feesSpentZar", toZar(dash.feesSpentCents()));
        ctx.put("safeToSpendPerDayZar", toZar(dash.safeToSpendPerDayCents()));
        ctx.put("paydaySplit", Map.of(
                "lockInSavingsZar", toZar(dash.paydayPlan().lockInSavingsCents()),
                "keepOnCardZar", toZar(dash.paydayPlan().keepOnCardCents()),
                "withdrawAsCashZar", toZar(dash.paydayPlan().withdrawAsCashCents())));
        ctx.put("topCategoriesZar", analytics.categoryBreakdown().stream()
                .limit(5)
                .map(c -> Map.of(
                        "category", c.category().name(),
                        "group", c.category().spendingGroup().name(),
                        "spentZar", toZar(c.spentCents()),
                        "percent", c.percentOfTotal()))
                .toList());
        ctx.put("sixMonthLeaks", Map.of(
                "wantsTotalZar", toZar(analytics.moneyLeaks().wantsTotalCents()),
                "bankFeesTotalZar", toZar(analytics.moneyLeaks().bankFeesTotalCents()),
                "smallSwipesUnderR50Zar", toZar(analytics.moneyLeaks().smallSwipesUnderR50TotalCents()),
                "smallSwipesCount", analytics.moneyLeaks().smallSwipesCount(),
                "recurringAnnualizedZar", toZar(analytics.moneyLeaks().recurringAnnualizedCents()),
                "missedSavingsZar", toZar(analytics.stingReport().missedSavingsCents())));
        try {
            return objectMapper.writeValueAsString(ctx);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private CoachPayload buildFallbackPayload(SafeToSpendResponse dash, AnalyticsSummaryResponse analytics) {
        String verdict;
        if (dash.cycleIncomeCents() == 0) {
            verdict = "No allowance income detected in this cycle yet. Import your latest Capitec CSV right after payday to unlock your full plan.";
        } else if (dash.remainingBudgetCents() < 0) {
            verdict = String.format(
                    "You are R%.0f over your spendable pool with %d day(s) left before payday — pause all non-essential swipes immediately.",
                    Math.abs(dash.remainingBudgetCents()) / 100.0, dash.daysRemaining());
        } else {
            verdict = String.format(
                    "You have R%.0f/day safe to spend for the next %d day(s), while protecting your R%.0f %s savings target.",
                    dash.safeToSpendPerDayCents() / 100.0,
                    dash.daysRemaining(),
                    dash.autoSaveTargetCents() / 100.0,
                    dash.savingsIntensity().name());
        }

        List<String> leaks = new ArrayList<>();
        if (analytics.moneyLeaks().wantsTotalCents() > 0) {
            leaks.add(String.format(
                    "Wants & impulse spending drained R%.0f over the last %d cycle(s).",
                    analytics.moneyLeaks().wantsTotalCents() / 100.0, analytics.monthsAnalyzed()));
        }
        if (analytics.moneyLeaks().smallSwipesCount() > 0) {
            leaks.add(String.format(
                    "%d small card swipes under R50 added up to R%.0f.",
                    analytics.moneyLeaks().smallSwipesCount(),
                    analytics.moneyLeaks().smallSwipesUnderR50TotalCents() / 100.0));
        }
        if (analytics.moneyLeaks().bankFeesTotalCents() > 0) {
            leaks.add(String.format(
                    "Avoidable bank & insufficient-funds fees cost R%.0f.",
                    analytics.moneyLeaks().bankFeesTotalCents() / 100.0));
        }
        if (leaks.isEmpty()) {
            leaks.add("No major spending leaks detected yet — keep importing statements weekly to track trends.");
        }

        List<String> steps = List.of(
                String.format("Keep daily spending at or below R%.0f/day until %s.",
                        dash.safeToSpendPerDayCents() / 100.0, dash.nextPayday()),
                String.format("Transfer your R%.0f savings target to My Savings before weekend spending starts.",
                        dash.autoSaveTargetCents() / 100.0),
                "Review recurring subscriptions and cancel anything you did not use this month.");

        return new CoachPayload(verdict, leaks, steps, dash.paydayPlan().summary());
    }

    private CoachPayload parsePayload(String json) {
        try {
            JsonNode node = objectMapper.readTree(json);
            String verdict = node.path("verdict").asString("");
            String cashTip = node.path("paydayCashTip").asString("");
            List<String> leaks = readStringList(node.path("moneyLeaks"));
            List<String> steps = readStringList(node.path("actionSteps"));
            if (verdict.isBlank()) {
                return null;
            }
            return new CoachPayload(verdict, leaks, steps, cashTip);
        } catch (Exception ex) {
            return null;
        }
    }

    private List<String> readStringList(JsonNode arrayNode) {
        List<String> items = new ArrayList<>();
        if (arrayNode.isArray()) {
            for (JsonNode el : arrayNode) {
                String s = el.asString("");
                if (!s.isBlank()) {
                    items.add(s);
                }
            }
        }
        return items;
    }

    private String serializePayload(CoachPayload payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private double toZar(long cents) {
        return Math.round(cents) / 100.0;
    }

    private record CoachPayload(
            String verdict,
            List<String> moneyLeaks,
            List<String> actionSteps,
            String paydayCashTip) {}
}
