package com.randsafe.web.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record UpsertEnvelopeRequest(
        @NotNull Long categoryId,
        @NotBlank String cycleKey,
        @Min(0) long limitCents,
        @Min(1) @Max(100) int alertThresholdPct) {}
