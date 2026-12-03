package com.randsafe.parser;

import com.randsafe.domain.EntryType;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record ParsedRow(
        String accountHash,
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
        String fingerprint) {}
