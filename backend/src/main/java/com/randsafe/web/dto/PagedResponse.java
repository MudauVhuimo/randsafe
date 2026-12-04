package com.randsafe.web.dto;

import java.util.List;
import org.springframework.data.domain.Page;

public record PagedResponse<T>(
        List<T> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        Long totalAmountCents) {

    public static <T> PagedResponse<T> from(Page<T> springPage) {
        return from(springPage, null);
    }

    public static <T> PagedResponse<T> from(Page<T> springPage, Long totalAmountCents) {
        return new PagedResponse<>(
                springPage.getContent(),
                springPage.getNumber(),
                springPage.getSize(),
                springPage.getTotalElements(),
                springPage.getTotalPages(),
                totalAmountCents);
    }
}
