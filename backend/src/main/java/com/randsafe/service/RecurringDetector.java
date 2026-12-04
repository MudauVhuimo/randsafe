package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.EntryType;
import com.randsafe.repository.BankTransactionRepository;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RecurringDetector {

    private final BankTransactionRepository txRepo;

    public RecurringDetector(BankTransactionRepository txRepo) {
        this.txRepo = txRepo;
    }

    /**
     * Marks transactions as recurring if:
     * 1) They belong to the "subscriptions" category (e.g. Netflix, YouTube Music, Uber One, Spotify, Apple), OR
     * 2) The same sanitized expense merchant recurs across 3+ distinct months with consistent amounts (within ±20% of median).
     */
    @Transactional
    public int detectAndFlagRecurring() {
        List<BankTransaction> all = txRepo.findAll();
        Map<String, List<BankTransaction>> expensesByMerchant = new HashMap<>();

        int flagged = 0;
        for (BankTransaction tx : all) {
            if (tx.getEntryType() != EntryType.EXPENSE || tx.getAmountCents() >= 0) {
                continue;
            }
            if ("subscriptions".equals(tx.getCategory().getSlug())) {
                if (!tx.isRecurring()) {
                    tx.markRecurring(true);
                    txRepo.save(tx);
                    flagged++;
                }
                continue;
            }
            String merchant = AiCategorisationService.sanitizeMerchant(tx.getDescription())
                    .toUpperCase(Locale.ROOT);
            if (merchant.length() >= 3) {
                expensesByMerchant.computeIfAbsent(merchant, k -> new ArrayList<>()).add(tx);
            }
        }

        for (List<BankTransaction> group : expensesByMerchant.values()) {
            Set<YearMonth> distinctMonths = new HashSet<>();
            List<Long> amounts = new ArrayList<>(group.size());
            for (BankTransaction tx : group) {
                distinctMonths.add(YearMonth.from(tx.getTransactionAt()));
                amounts.add(Math.abs(tx.getAmountCents()));
            }
            if (distinctMonths.size() < 3) {
                continue;
            }
            amounts.sort(Long::compareTo);
            long median = amounts.get(amounts.size() / 2);
            if (median <= 0) {
                continue;
            }
            long consistentCount = amounts.stream()
                    .filter(a -> Math.abs(a - median) <= Math.max(500L, Math.round(median * 0.20)))
                    .count();
            // Avoid flagging frequent variable-amount merchants like Checkers or KFC (only consistent subscription-like charges)
            boolean isMonthlyLikeFrequency = group.size() <= distinctMonths.size() * 2;
            if (isMonthlyLikeFrequency && consistentCount >= 3 && (consistentCount * 1.0 / group.size()) >= 0.70) {
                for (BankTransaction tx : group) {
                    if (!tx.isRecurring()) {
                        tx.markRecurring(true);
                        txRepo.save(tx);
                        flagged++;
                    }
                }
            }
        }
        return flagged;
    }
}
