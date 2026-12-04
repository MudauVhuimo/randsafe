package com.randsafe.web.dto;

import com.randsafe.domain.RuleMatchField;
import com.randsafe.domain.RuleMatchType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record UpsertRuleRequest(
        @NotNull Long categoryId,
        @NotNull RuleMatchField matchField,
        @NotNull RuleMatchType matchType,
        @NotBlank String pattern,
        Integer priority,
        Boolean active) {}
