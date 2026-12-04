package com.randsafe.web.dto;

import com.randsafe.domain.CategoryRule;
import com.randsafe.domain.RuleMatchField;
import com.randsafe.domain.RuleMatchType;
import java.time.Instant;

public record CategoryRuleDto(
        Long id,
        CategoryDto category,
        RuleMatchField matchField,
        RuleMatchType matchType,
        String pattern,
        int priority,
        boolean active,
        Instant createdAt) {

    public static CategoryRuleDto from(CategoryRule rule) {
        return new CategoryRuleDto(
                rule.getId(),
                CategoryDto.from(rule.getCategory()),
                rule.getMatchField(),
                rule.getMatchType(),
                rule.getPattern(),
                rule.getPriority(),
                rule.isActive(),
                rule.getCreatedAt());
    }
}
