package com.randsafe.web.dto;

import jakarta.validation.constraints.NotNull;

public record RecategoriseRequest(
        @NotNull Long categoryId,
        boolean createRule,
        String rulePattern,
        String displayName) {

    public RecategoriseRequest(Long categoryId, boolean createRule, String rulePattern) {
        this(categoryId, createRule, rulePattern, null);
    }
}
