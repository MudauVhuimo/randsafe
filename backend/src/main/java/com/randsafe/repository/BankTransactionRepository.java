package com.randsafe.repository;

import com.randsafe.domain.BankTransaction;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface BankTransactionRepository
        extends JpaRepository<BankTransaction, UUID>, JpaSpecificationExecutor<BankTransaction> {

    boolean existsByFingerprint(String fingerprint);

    List<BankTransaction> findByAccountHashAndPendingTrueAndAmountCentsAndTransactionAtBetween(
            String accountHash, long amountCents, LocalDateTime from, LocalDateTime to);

    List<BankTransaction> findByCategoryLockedFalse();

    List<BankTransaction> findByTransactionAtBetweenOrderByTransactionAtDesc(
            LocalDateTime startInclusive, LocalDateTime endExclusive);

    Optional<BankTransaction> findFirstByOrderByTransactionAtDesc();

    Optional<BankTransaction> findFirstByBalanceAfterCentsIsNotNullOrderByTransactionAtDesc();

    List<BankTransaction> findTop10ByBalanceAfterCentsIsNotNullOrderByTransactionAtDesc();

    List<BankTransaction> findByPendingTrue();
}
