package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.repository.BankTransactionRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
public class BalanceCalculator {

    public record BalanceSnapshot(
            long settledBalanceCents,
            long pendingHoldsCents,
            long availableBalanceCents) {}

    public BalanceSnapshot compute(BankTransactionRepository txRepo) {
        List<BankTransaction> topSettled = txRepo.findTop10ByBalanceAfterCentsIsNotNullOrderByTransactionAtDesc();
        long settledBalanceCents = resolveLatestSettledBalance(topSettled);

        long pendingHoldsCents = txRepo.findByPendingTrue().stream()
                .filter(tx -> tx.getAmountCents() < 0)
                .mapToLong(tx -> Math.abs(tx.getAmountCents()))
                .sum();

        return new BalanceSnapshot(
                settledBalanceCents,
                pendingHoldsCents,
                settledBalanceCents - pendingHoldsCents);
    }

    long resolveLatestSettledBalance(List<BankTransaction> sortedDescSettled) {
        if (sortedDescSettled == null || sortedDescSettled.isEmpty()) {
            return 0L;
        }
        LocalDateTime latestTime = sortedDescSettled.getFirst().getTransactionAt();
        List<BankTransaction> sameMinute = sortedDescSettled.stream()
                .filter(tx -> latestTime.equals(tx.getTransactionAt()) && tx.getBalanceAfterCents() != null)
                .toList();

        if (sameMinute.size() <= 1) {
            Long bal = sortedDescSettled.getFirst().getBalanceAfterCents();
            return bal == null ? 0L : bal;
        }

        // If txA happened before txB at the same minute, txB.balance - txB.amount == txA.balance.
        // The chain tail's balance is never another same-minute row's predecessor balance.
        Set<Long> predecessorBalances = sameMinute.stream()
                .map(tx -> tx.getBalanceAfterCents() - tx.getAmountCents())
                .collect(Collectors.toSet());

        return sameMinute.stream()
                .filter(tx -> !predecessorBalances.contains(tx.getBalanceAfterCents()))
                .findFirst()
                .orElse(sameMinute.getFirst())
                .getBalanceAfterCents();
    }
}
