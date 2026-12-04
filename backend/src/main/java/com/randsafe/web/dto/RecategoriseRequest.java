package com.randsafe.web.dto;

import jakarta.validation.constraints.NotNull;

public record RecategoriseRequest(
        @NotNull Long categoryId,
        boolean createRule,
        String rulePattern) {}
