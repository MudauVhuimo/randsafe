package com.randsafe.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.randsafe.domain.BankTransaction;
import com.randsafe.repository.BankTransactionRepository;
import com.randsafe.service.CsvImportService.ImportSummaryResponse;
import java.io.InputStream;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class CsvImportServiceIntegrationTest {

    @Autowired
    private CsvImportService csvImportService;

    @Autowired
    private BankTransactionRepository transactionRepository;

    @BeforeEach
    void cleanTransactions() {
        transactionRepository.deleteAll();
    }

    @Test
    void importsIdempotentlyAndReconcilesPendingTransactions() {
        // 1. Initial upload
        InputStream first = getClass().getResourceAsStream("/fixtures/capitec_sample.csv");
        ImportSummaryResponse summary1 = csvImportService.importCsv("CAPITEC", "nov.csv", first);

        assertThat(summary1.totalRows()).isEqualTo(11);
        assertThat(summary1.importedRows()).isEqualTo(10);
        assertThat(summary1.duplicateRows()).isEqualTo(0);
        assertThat(summary1.reconciledPendingRows()).isEqualTo(0);
        assertThat(summary1.skippedZeroAmountRows()).isEqualTo(1);

        // Verify rule precedence: Uber Eats -> takeaways-dining (not transport), Insf Funds Fee -> bank-fees (not subscriptions)
        List<BankTransaction> allAfterFirst = transactionRepository.findAll();
        assertThat(allAfterFirst).hasSize(10);

        BankTransaction uberEats = allAfterFirst.stream()
                .filter(t -> t.getDescription().contains("Uber Eats"))
                .findFirst()
                .orElseThrow();
        assertThat(uberEats.getCategory().getSlug()).isEqualTo("takeaways-dining");

        BankTransaction appleFee = allAfterFirst.stream()
                .filter(t -> t.getDescription().contains("Insufficient Funds Fee"))
                .findFirst()
                .orElseThrow();
        assertThat(appleFee.getCategory().getSlug()).isEqualTo("bank-fees");

        // 2. Re-uploading identical CSV produces 0 new rows and 10 duplicates
        InputStream second = getClass().getResourceAsStream("/fixtures/capitec_sample.csv");
        ImportSummaryResponse summary2 = csvImportService.importCsv("CAPITEC", "nov_reupload.csv", second);

        assertThat(summary2.importedRows()).isEqualTo(0);
        assertThat(summary2.duplicateRows()).isEqualTo(10);
        assertThat(summary2.reconciledPendingRows()).isEqualTo(0);
        assertThat(transactionRepository.count()).isEqualTo(10);

        // 3. Follow-up CSV with overlapping row (reset Nr=1), settled KFC pending row, and 1 new Vodacom row
        InputStream followup = getClass().getResourceAsStream("/fixtures/capitec_settled_followup.csv");
        ImportSummaryResponse summary3 = csvImportService.importCsv("CAPITEC", "dec_followup.csv", followup);

        assertThat(summary3.duplicateRows()).isEqualTo(1); // Uber Eats ignored despite Nr resetting to 1
        assertThat(summary3.reconciledPendingRows()).isEqualTo(1); // Pending KFC upgraded to settled
        assertThat(summary3.importedRows()).isEqualTo(1); // New Vodacom purchase
        assertThat(transactionRepository.count()).isEqualTo(11);

        BankTransaction settledKfc = transactionRepository.findAll().stream()
                .filter(t -> t.getDescription().contains("KFC Braamfontein"))
                .findFirst()
                .orElseThrow();
        assertThat(settledKfc.isPending()).isFalse();
        assertThat(settledKfc.getBalanceAfterCents()).isEqualTo(241_410L);
        assertThat(settledKfc.getDescription()).isEqualTo("KFC Braamfontein (Card 1234)");
    }
}
