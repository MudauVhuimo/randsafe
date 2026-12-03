package com.randsafe.parser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.randsafe.domain.EntryType;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class CapitecCsvParserTest {

    private final CapitecCsvParser parser = new CapitecCsvParser();

    @Test
    void parsesAllCapitecEdgeCasesAccurately() {
        InputStream stream = getClass().getResourceAsStream("/fixtures/capitec_sample.csv");
        assertThat(stream).isNotNull();

        ParsedStatement statement = parser.parse(stream);

        assertThat(statement.bankCode()).isEqualTo("CAPITEC");
        assertThat(statement.totalDataRows()).isEqualTo(11);
        assertThat(statement.skippedZeroAmountRows()).isEqualTo(1);
        assertThat(statement.rows()).hasSize(10);

        // Income row
        ParsedRow allowance = statement.rows().get(0);
        assertThat(allowance.entryType()).isEqualTo(EntryType.INCOME);
        assertThat(allowance.amountCents()).isEqualTo(250_000L);
        assertThat(allowance.balanceAfterCents()).isEqualTo(260_000L);
        assertThat(allowance.accountHash()).hasSize(16).doesNotContain("9999000001");

        // Live Better round-up classified as TRANSFER_OUT
        ParsedRow sweep = statement.rows().get(2);
        assertThat(sweep.entryType()).isEqualTo(EntryType.TRANSFER_OUT);
        assertThat(sweep.amountCents()).isEqualTo(-450L);

        // Insufficient Funds fee classified as FEE
        ParsedRow fee = statement.rows().get(3);
        assertThat(fee.entryType()).isEqualTo(EntryType.FEE);
        assertThat(fee.amountCents()).isEqualTo(-200L);

        // Two legitimate identical transfers in the same minute have distinct fingerprints
        ParsedRow tx1 = statement.rows().get(4);
        ParsedRow tx2 = statement.rows().get(5);
        assertThat(tx1.entryType()).isEqualTo(EntryType.TRANSFER_IN);
        assertThat(tx2.entryType()).isEqualTo(EntryType.TRANSFER_IN);
        assertThat(tx1.amountCents()).isEqualTo(5_000L);
        assertThat(tx2.amountCents()).isEqualTo(5_000L);
        assertThat(tx1.fingerprint()).isNotEqualTo(tx2.fingerprint());

        // Recurring subscription detected via |REC_RECURRING_TXN
        ParsedRow netflix = statement.rows().get(6);
        assertThat(netflix.recurring()).isTrue();
        assertThat(netflix.amountCents()).isEqualTo(-9_900L);

        // Refund detected
        ParsedRow refund = statement.rows().get(7);
        assertThat(refund.entryType()).isEqualTo(EntryType.REFUND);
        assertThat(refund.amountCents()).isEqualTo(12_000L);

        // Pending row detected with null balance
        ParsedRow pending = statement.rows().get(9);
        assertThat(pending.pending()).isTrue();
        assertThat(pending.balanceAfterCents()).isNull();
        assertThat(pending.amountCents()).isEqualTo(-6_990L);
    }

    @Test
    void rejectsMalformedHeader() {
        String badCsv = "Date,Description,Amount\n2026-11-01,Test,-10.00\n";
        InputStream stream = new ByteArrayInputStream(badCsv.getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> parser.parse(stream))
                .isInstanceOf(CsvParseException.class)
                .hasMessageContaining("Missing columns");
    }
}
