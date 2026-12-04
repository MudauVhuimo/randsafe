package com.randsafe.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "bank_transaction")
public class BankTransaction {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "import_batch_id", nullable = false)
    private ImportBatch importBatch;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(name = "account_hash", nullable = false, length = 64)
    private String accountHash;

    @Column(name = "posting_date", nullable = false)
    private LocalDate postingDate;

    @Column(name = "transaction_at", nullable = false)
    private LocalDateTime transactionAt;

    @Column(nullable = false, length = 255)
    private String description;

    @Column(name = "display_name", length = 120)
    private String displayName;

    @Enumerated(EnumType.STRING)
    @Column(name = "display_name_source", nullable = false, length = 16)
    private DisplayNameSource displayNameSource = DisplayNameSource.RULE;

    @Column(name = "original_description", nullable = false, length = 255)
    private String originalDescription;

    @Column(name = "bank_parent_category", length = 100)
    private String bankParentCategory;

    @Column(name = "bank_category", length = 100)
    private String bankCategory;

    @Enumerated(EnumType.STRING)
    @Column(name = "entry_type", nullable = false, length = 32)
    private EntryType entryType;

    @Column(name = "amount_cents", nullable = false)
    private long amountCents;

    @Column(name = "balance_after_cents")
    private Long balanceAfterCents;

    @Column(name = "is_pending", nullable = false)
    private boolean pending;

    @Column(name = "is_recurring", nullable = false)
    private boolean recurring;

    @Column(name = "category_locked", nullable = false)
    private boolean categoryLocked;

    @Column(nullable = false, unique = true, length = 64)
    private String fingerprint;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected BankTransaction() {}

    public BankTransaction(
            UUID id,
            ImportBatch importBatch,
            Category category,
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
            boolean categoryLocked,
            String fingerprint,
            Instant createdAt) {
        this.id = id;
        this.importBatch = importBatch;
        this.category = category;
        this.accountHash = accountHash;
        this.postingDate = postingDate;
        this.transactionAt = transactionAt;
        this.description = description;
        this.originalDescription = originalDescription;
        this.bankParentCategory = bankParentCategory;
        this.bankCategory = bankCategory;
        this.entryType = entryType;
        this.amountCents = amountCents;
        this.balanceAfterCents = balanceAfterCents;
        this.pending = pending;
        this.recurring = recurring;
        this.categoryLocked = categoryLocked;
        this.fingerprint = fingerprint;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public ImportBatch getImportBatch() { return importBatch; }
    public Category getCategory() { return category; }
    public String getAccountHash() { return accountHash; }
    public LocalDate getPostingDate() { return postingDate; }
    public LocalDateTime getTransactionAt() { return transactionAt; }
    public String getDescription() { return description; }
    public String getDisplayName() { return displayName; }
    public DisplayNameSource getDisplayNameSource() { return displayNameSource; }
    public String getOriginalDescription() { return originalDescription; }
    public String getBankParentCategory() { return bankParentCategory; }
    public String getBankCategory() { return bankCategory; }
    public EntryType getEntryType() { return entryType; }
    public long getAmountCents() { return amountCents; }
    public Long getBalanceAfterCents() { return balanceAfterCents; }
    public boolean isPending() { return pending; }
    public boolean isRecurring() { return recurring; }
    public boolean isCategoryLocked() { return categoryLocked; }
    public String getFingerprint() { return fingerprint; }
    public Instant getCreatedAt() { return createdAt; }

    public void setCategory(Category category, boolean locked) {
        this.category = category;
        this.categoryLocked = locked;
    }

    public void markRecurring(boolean recurring) {
        this.recurring = recurring;
    }

    public boolean updateDisplayName(String displayName) {
        return updateDisplayName(displayName, DisplayNameSource.RULE);
    }

    public boolean updateDisplayName(String displayName, DisplayNameSource source) {
        if (displayName == null || displayName.isBlank()) {
            return false;
        }
        DisplayNameSource effectiveSource = source == null ? DisplayNameSource.RULE : source;
        DisplayNameSource currentSource = this.displayNameSource == null ? DisplayNameSource.RULE : this.displayNameSource;
        if (this.displayName != null && !this.displayName.isBlank() && !effectiveSource.canOverwrite(currentSource)) {
            return false;
        }
        String trimmed = displayName.trim();
        if (trimmed.length() > 120) {
            trimmed = trimmed.substring(0, 120).trim();
        }
        if (trimmed.equals(this.displayName) && effectiveSource == currentSource) {
            return false;
        }
        this.displayName = trimmed;
        this.displayNameSource = effectiveSource;
        return true;
    }

    public void reconcileSettled(
            ImportBatch latestBatch,
            LocalDate settledPostingDate,
            String settledDescription,
            String settledOriginalDescription,
            Long settledBalanceAfterCents,
            String settledFingerprint) {
        this.importBatch = latestBatch;
        this.postingDate = settledPostingDate;
        this.description = settledDescription;
        this.originalDescription = settledOriginalDescription;
        this.balanceAfterCents = settledBalanceAfterCents;
        this.pending = false;
        this.fingerprint = settledFingerprint;
    }
}
