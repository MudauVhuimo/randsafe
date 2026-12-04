package com.randsafe.web.dto;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.EntryType;
import com.randsafe.service.MerchantNameCleaner;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

public record TransactionDto(
        UUID id,
        LocalDate postingDate,
        LocalDateTime transactionAt,
        String displayName,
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
        String cleanName = tx.getDisplayName() != null && !tx.getDisplayName().isBlank()
                ? tx.getDisplayName()
                : MerchantNameCleaner.clean(tx.getDescription(), tx.getOriginalDescription());
        return new TransactionDto(
                tx.getId(),
                tx.getPostingDate(),
                tx.getTransactionAt(),
                cleanName,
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
