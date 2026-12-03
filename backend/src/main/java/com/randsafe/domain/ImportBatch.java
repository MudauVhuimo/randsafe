package com.randsafe.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "import_batch")
public class ImportBatch {

    @Id
    private UUID id;

    @Column(name = "bank_code", nullable = false, length = 32)
    private String bankCode;

    @Column(nullable = false, length = 255)
    private String filename;

    @Column(name = "account_hash", nullable = false, length = 64)
    private String accountHash;

    @Column(name = "total_rows", nullable = false)
    private int totalRows;

    @Column(name = "imported_rows", nullable = false)
    private int importedRows;

    @Column(name = "duplicate_rows", nullable = false)
    private int duplicateRows;

    @Column(name = "reconciled_pending_rows", nullable = false)
    private int reconciledPendingRows;

    @Column(name = "skipped_rows", nullable = false)
    private int skippedRows;

    @Column(name = "imported_at", nullable = false)
    private Instant importedAt;

    protected ImportBatch() {}

    public ImportBatch(
            UUID id,
            String bankCode,
            String filename,
            String accountHash,
            int totalRows,
            int importedRows,
            int duplicateRows,
            int reconciledPendingRows,
            int skippedRows,
            Instant importedAt) {
        this.id = id;
        this.bankCode = bankCode;
        this.filename = filename;
        this.accountHash = accountHash;
        this.totalRows = totalRows;
        this.importedRows = importedRows;
        this.duplicateRows = duplicateRows;
        this.reconciledPendingRows = reconciledPendingRows;
        this.skippedRows = skippedRows;
        this.importedAt = importedAt;
    }

    public UUID getId() { return id; }
    public String getBankCode() { return bankCode; }
    public String getFilename() { return filename; }
    public String getAccountHash() { return accountHash; }
    public int getTotalRows() { return totalRows; }
    public int getImportedRows() { return importedRows; }
    public int getDuplicateRows() { return duplicateRows; }
    public int getReconciledPendingRows() { return reconciledPendingRows; }
    public int getSkippedRows() { return skippedRows; }
    public Instant getImportedAt() { return importedAt; }

    public void updateCounts(int importedRows, int duplicateRows, int reconciledPendingRows, int skippedRows) {
        this.importedRows = importedRows;
        this.duplicateRows = duplicateRows;
        this.reconciledPendingRows = reconciledPendingRows;
        this.skippedRows = skippedRows;
    }
}
