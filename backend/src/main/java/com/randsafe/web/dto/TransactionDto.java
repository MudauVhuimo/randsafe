package com.randsafe.web.dto;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.EntryType;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

public record TransactionDto(
        UUID id,
        LocalDate postingDate,
        LocalDateTime transactionAt,
        String description,
        String originalDescription,
        String bankParentCategory,
        String bankCategory,
        EntryType entryType,
        long amountCents,
        Long balanceAfterCents,
        boolean pending,
        boolean recurring,
        boolean categoryLocked,
        CategoryDto category) {

    public static TransactionDto from(BankTransaction tx) {
        return new TransactionDto(
                tx.getId(),
                tx.getPostingDate(),
                tx.getTransactionAt(),
                tx.getDescription(),
                tx.getOriginalDescription(),
                tx.getBankParentCategory(),
                tx.getBankCategory(),
                tx.getEntryType(),
                tx.getAmountCents(),
                tx.getBalanceAfterCents(),
                tx.isPending(),
                tx.isRecurring(),
                tx.isCategoryLocked(),
                CategoryDto.from(tx.getCategory()));
    }
}
