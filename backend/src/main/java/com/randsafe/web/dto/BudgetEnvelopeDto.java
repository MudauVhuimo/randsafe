package com.randsafe.web.dto;

import com.randsafe.domain.BudgetEnvelope;

public record BudgetEnvelopeDto(
        Long id,
        CategoryDto category,
        String cycleKey,
        long limitCents,
        int alertThresholdPct) {

    public static BudgetEnvelopeDto from(BudgetEnvelope env) {
        return new BudgetEnvelopeDto(
                env.getId(),
                CategoryDto.from(env.getCategory()),
                env.getCycleKey(),
                env.getLimitCents(),
                env.getAlertThresholdPct());
    }
}
