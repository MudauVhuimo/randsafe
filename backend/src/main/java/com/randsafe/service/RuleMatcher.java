package com.randsafe.service;

import com.randsafe.domain.CategoryRule;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;
import org.springframework.stereotype.Component;

@Component
public class RuleMatcher {

    public boolean matches(CategoryRule rule, String description, String originalDescription) {
        if (!rule.isActive() || rule.getPattern() == null || rule.getPattern().isBlank()) {
            return false;
        }
        return switch (rule.getMatchField()) {
            case DESCRIPTION -> matchesText(rule, description);
            case ORIGINAL_DESCRIPTION -> matchesText(rule, originalDescription);
            case ANY -> matchesText(rule, description) || matchesText(rule, originalDescription);
        };
    }

    private boolean matchesText(CategoryRule rule, String text) {
        if (text == null || text.isBlank()) {
            return false;
        }
        String candidate = text.trim();
        String pattern = rule.getPattern().trim();

        return switch (rule.getMatchType()) {
            case CONTAINS -> candidate.toUpperCase(Locale.ROOT).contains(pattern.toUpperCase(Locale.ROOT));
            case STARTS_WITH -> candidate.toUpperCase(Locale.ROOT).startsWith(pattern.toUpperCase(Locale.ROOT));
            case REGEX -> {
                try {
                    yield Pattern.compile(pattern, Pattern.CASE_INSENSITIVE).matcher(candidate).find();
                } catch (PatternSyntaxException e) {
                    yield false;
                }
            }
        };
    }
}
