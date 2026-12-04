package com.randsafe.service;

import com.randsafe.domain.BankTransaction;
import com.randsafe.domain.Category;
import com.randsafe.domain.CategoryRule;
import com.randsafe.domain.ImportBatch;
import com.randsafe.parser.BankStatementParser;
import com.randsafe.parser.ParsedRow;
import com.randsafe.parser.ParsedStatement;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.repository.CategoryRepository;
import com.randsafe.repository.CategoryRuleRepository;
import com.randsafe.repository.CoachInsightCacheRepository;
import com.randsafe.repository.ImportBatchRepository;
import com.randsafe.service.BalanceCalculator.BalanceSnapshot;
import java.io.InputStream;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CsvImportService {

    public record ImportSummaryResponse(
            UUID batchId,
            String bankCode,
            String filename,
            int totalRows,
            int importedRows,
            int duplicateRows,
            int reconciledPendingRows,
            int skippedZeroAmountRows,
            long settledBalanceCents,
            long pendingHoldsCents,
            long availableBalanceCents,
            Instant importedAt) {}

    private final Map<String, BankStatementParser> parsersByBank;
    private final ImportBatchRepository importBatchRepository;
    private final BankTransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;
    private final CategoryRuleRepository ruleRepository;
    private final CoachInsightCacheRepository coachCacheRepository;
    private final CategorisationService categorisationService;
    private final BalanceCalculator balanceCalculator;
    private final DataCleanupService dataCleanupService;

    public CsvImportService(
            List<BankStatementParser> parsers,
            ImportBatchRepository importBatchRepository,
            BankTransactionRepository transactionRepository,
            CategoryRepository categoryRepository,
            CategoryRuleRepository ruleRepository,
            CoachInsightCacheRepository coachCacheRepository,
            CategorisationService categorisationService,
            BalanceCalculator balanceCalculator,
            DataCleanupService dataCleanupService) {
        this.parsersByBank = parsers.stream()
                .collect(Collectors.toMap(p -> p.bankCode().toUpperCase(Locale.ROOT), Function.identity()));
        this.importBatchRepository = importBatchRepository;
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
        this.ruleRepository = ruleRepository;
        this.coachCacheRepository = coachCacheRepository;
        this.categorisationService = categorisationService;
        this.balanceCalculator = balanceCalculator;
        this.dataCleanupService = dataCleanupService;
    }

    @Transactional
    public ImportSummaryResponse importCsv(String bankCode, String filename, InputStream csvStream) {
        String normalizedBank = bankCode == null ? "" : bankCode.trim().toUpperCase(Locale.ROOT);
        BankStatementParser parser = parsersByBank.get(normalizedBank);
        if (parser == null) {
            throw new IllegalArgumentException("Unsupported bank code: " + bankCode);
        }

        ParsedStatement statement = parser.parse(csvStream);
        Instant now = Instant.now();

        ImportBatch batch = importBatchRepository.saveAndFlush(new ImportBatch(
                UUID.randomUUID(),
                statement.bankCode(),
                filename == null || filename.isBlank() ? "statement.csv" : filename,
                statement.accountHash(),
                statement.totalDataRows(),
                0,
                0,
                0,
                statement.skippedZeroAmountRows(),
                now));

        Map<String, Category> categoriesBySlug = categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getSlug, Function.identity()));
        List<CategoryRule> activeRules = ruleRepository.findByActiveTrueOrderByPriorityAscIdAsc();

        int imported = 0;
        int duplicates = 0;
        int reconciled = 0;

        for (ParsedRow row : statement.rows()) {
            if (transactionRepository.existsByFingerprint(row.fingerprint())) {
                duplicates++;
                continue;
            }

            if (!row.pending()) {
                Optional<BankTransaction> pendingMatch = findMatchingPending(row);
                if (pendingMatch.isPresent()) {
                    BankTransaction pendingTx = pendingMatch.get();
                    pendingTx.reconcileSettled(
                            batch,
                            row.postingDate(),
                            row.description(),
                            row.originalDescription(),
                            row.balanceAfterCents(),
                            row.fingerprint());
                    pendingTx.updateDisplayName(MerchantNameCleaner.clean(row.description(), row.originalDescription()));
                    transactionRepository.save(pendingTx);
                    reconciled++;
                    continue;
                }
            }

            Category resolvedCategory = categorisationService.resolve(
                    row.entryType(),
                    row.description(),
                    row.originalDescription(),
                    row.bankCategory(),
                    row.bankParentCategory(),
                    activeRules,
                    categoriesBySlug);
            BankTransaction entity = new BankTransaction(
                    UUID.randomUUID(),
                    batch,
                    resolvedCategory,
                    row.accountHash(),
                    row.postingDate(),
                    row.transactionAt(),
                    row.description(),
                    row.originalDescription(),
                    row.bankParentCategory(),
                    row.bankCategory(),
                    row.entryType(),
                    row.amountCents(),
                    row.balanceAfterCents(),
                    row.pending(),
                    row.recurring(),
                    false,
                    row.fingerprint(),
                    now);
            entity.updateDisplayName(MerchantNameCleaner.clean(row.description(), row.originalDescription()));
            transactionRepository.save(entity);
            imported++;
        }

        batch.updateCounts(imported, duplicates, reconciled, statement.skippedZeroAmountRows());
        importBatchRepository.save(batch);
        transactionRepository.flush();

        if (imported > 0 || reconciled > 0) {
            dataCleanupService.cleanAfterImport();
            coachCacheRepository.deleteAll();
        }

        BalanceSnapshot balance = balanceCalculator.compute(transactionRepository);

        return new ImportSummaryResponse(
                batch.getId(),
                batch.getBankCode(),
                batch.getFilename(),
                batch.getTotalRows(),
                imported,
                duplicates,
                reconciled,
                statement.skippedZeroAmountRows(),
                balance.settledBalanceCents(),
                balance.pendingHoldsCents(),
                balance.availableBalanceCents(),
                now);
    }

    @Transactional(readOnly = true)
    public List<ImportSummaryResponse> listImportBatches() {
        BalanceSnapshot balance = balanceCalculator.compute(transactionRepository);
        return importBatchRepository.findAllByOrderByImportedAtDesc().stream()
                .map(b -> new ImportSummaryResponse(
                        b.getId(),
                        b.getBankCode(),
                        b.getFilename(),
                        b.getTotalRows(),
                        b.getImportedRows(),
                        b.getDuplicateRows(),
                        b.getReconciledPendingRows(),
                        b.getSkippedRows(),
                        balance.settledBalanceCents(),
                        balance.pendingHoldsCents(),
                        balance.availableBalanceCents(),
                        b.getImportedAt()))
                .toList();
    }

    private Optional<BankTransaction> findMatchingPending(ParsedRow settledRow) {
        List<BankTransaction> candidates = transactionRepository
                .findByAccountHashAndPendingTrueAndAmountCentsAndTransactionAtBetween(
                        settledRow.accountHash(),
                        settledRow.amountCents(),
                        settledRow.transactionAt().minusDays(5),
                        settledRow.transactionAt().plusDays(5));

        String settledNorm = normalizePendingMerchant(settledRow.description());
        return candidates.stream()
                .filter(c -> normalizePendingMerchant(c.getDescription()).equals(settledNorm))
                .findFirst();
    }

    public static String normalizePendingMerchant(String description) {
        if (description == null) {
            return "";
        }
        String trimmed = description.trim();
        if (trimmed.regionMatches(true, 0, "(Pending)", 0, "(Pending)".length())) {
            trimmed = trimmed.substring("(Pending)".length()).trim();
        }
        return trimmed.toUpperCase(Locale.ROOT).replaceAll("\\s+", " ");
    }
}
