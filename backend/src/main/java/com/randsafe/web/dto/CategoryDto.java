package com.randsafe.web.dto;

import com.randsafe.domain.Category;
import com.randsafe.domain.SpendingGroup;

public record CategoryDto(
        Long id,
        String slug,
        String name,
        String colorHex,
        String iconName,
        SpendingGroup spendingGroup,
        boolean countsAsSpending,
        boolean system) {

    public static CategoryDto from(Category c) {
        return new CategoryDto(
                c.getId(),
                c.getSlug(),
                c.getName(),
                c.getColorHex(),
                c.getIconName(),
                c.getSpendingGroup(),
                c.isCountsAsSpending(),
                c.isSystem());
    }
}
