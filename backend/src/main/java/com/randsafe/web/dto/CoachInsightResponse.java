package com.randsafe.web.dto;

import java.time.Instant;
import java.util.List;

public record CoachInsightResponse(
        String cycleKey,
        String provider,
        String modelName,
        boolean cached,
        Instant generatedAt,
        String verdict,
        List<String> moneyLeaks,
        List<String> actionSteps,
        String paydayCashTip) {}
