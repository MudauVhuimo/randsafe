package com.randsafe.parser;

import com.randsafe.domain.EntryType;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Component;

@Component
public class CapitecCsvParser implements BankStatementParser {

    public static final String BANK_CODE = "CAPITEC";

    private static final List<String> REQUIRED_HEADERS = List.of(
            "Nr",
            "Account",
            "Posting Date",
            "Transaction Date",
            "Description",
            "Original Description",
            "Parent Category",
            "Category",
            "Money In",
            "Money Out",
            "Fee",
            "Balance");

    private static final DateTimeFormatter POSTING_DATE_FMT = DateTimeFormatter.ISO_LOCAL_DATE;
    private static final DateTimeFormatter TX_DATE_TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    @Override
    public String bankCode() {
        return BANK_CODE;
    }

    @Override
    public ParsedStatement parse(InputStream csvStream) {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(csvStream, StandardCharsets.UTF_8))) {
            reader.mark(1);
            int firstChar = reader.read();
            if (firstChar != 0xFEFF && firstChar != -1) {
                reader.reset();
            }

            CSVFormat format = CSVFormat.DEFAULT.builder()
                    .setHeader()
                    .setSkipHeaderRecord(true)
                    .setIgnoreEmptyLines(true)
                    .setTrim(true)
                    .build();

            try (CSVParser parser = format.parse(reader)) {
                validateHeaders(parser.getHeaderNames());

                List<ParsedRow> rows = new ArrayList<>();
                Map<String, Integer> seenBaseKeys = new HashMap<>();
                int totalDataRows = 0;
                int skippedZeroAmount = 0;
                String statementAccountHash = "unknown";

                for (CSVRecord record : parser) {
                    totalDataRows++;
                    String account = safeGet(record, "Account");
                    String accountHash = sha256Hex(account).substring(0, 16);
                    if ("unknown".equals(statementAccountHash) && !account.isEmpty()) {
                        statementAccountHash = accountHash;
                    }

                    String moneyInRaw = safeGet(record, "Money In");
                    String moneyOutRaw = safeGet(record, "Money Out");
                    String feeRaw = safeGet(record, "Fee");

                    if (moneyInRaw.isEmpty() && moneyOutRaw.isEmpty() && feeRaw.isEmpty()) {
                        // Zero-amount failed attempts (e.g. Insufficient Funds notifications)
                        skippedZeroAmount++;
                        continue;
                    }

                    LocalDate postingDate = parsePostingDate(safeGet(record, "Posting Date"), record.getRecordNumber());
                    LocalDateTime txAt = parseTransactionDateTime(
                            safeGet(record, "Transaction Date"), postingDate, record.getRecordNumber());

                    String description = safeGet(record, "Description");
                    String originalDescription = safeGet(record, "Original Description");
                    String bankParentCategory = safeGet(record, "Parent Category");
                    String bankCategory = safeGet(record, "Category");

                    long amountCents;
                    boolean isFeeColumn = false;
                    if (!feeRaw.isEmpty()) {
                        amountCents = parseCents(feeRaw, "Fee", record.getRecordNumber());
                        if (amountCents > 0) {
                            amountCents = -amountCents;
                        }
                        isFeeColumn = true;
                    } else if (!moneyOutRaw.isEmpty()) {
                        amountCents = parseCents(moneyOutRaw, "Money Out", record.getRecordNumber());
                        if (amountCents > 0) {
                            amountCents = -amountCents;
                        }
                    } else {
                        amountCents = parseCents(moneyInRaw, "Money In", record.getRecordNumber());
                    }

                    String balanceRaw = safeGet(record, "Balance");
                    Long balanceAfterCents = balanceRaw.isEmpty()
                            ? null
                            : parseCents(balanceRaw, "Balance", record.getRecordNumber());

                    boolean pending = description.regionMatches(true, 0, "(Pending)", 0, "(Pending)".length());
                    boolean recurring = originalDescription.toUpperCase(Locale.ROOT).contains("REC_RECURRING_TXN");

                    EntryType entryType = classifyEntryType(
                            isFeeColumn, amountCents, description, originalDescription, bankParentCategory, bankCategory);

                    String baseKey = String.join(
                            "|",
                            accountHash,
                            postingDate.toString(),
                            txAt.toString(),
                            originalDescription,
                            Long.toString(amountCents),
                            balanceAfterCents == null ? "PENDING" : Long.toString(balanceAfterCents));
                    int occurrenceSeq = seenBaseKeys.merge(baseKey, 1, Integer::sum);
                    String fingerprint = sha256Hex(baseKey + "|" + occurrenceSeq);

                    rows.add(new ParsedRow(
                            accountHash,
                            postingDate,
                            txAt,
                            description,
                            originalDescription,
                            bankParentCategory,
                            bankCategory,
                            entryType,
                            amountCents,
                            balanceAfterCents,
                            pending,
                            recurring,
                            fingerprint));
                }

                return new ParsedStatement(BANK_CODE, statementAccountHash, totalDataRows, skippedZeroAmount, rows);
            }
        } catch (IOException e) {
            throw new CsvParseException("Failed to read Capitec CSV stream: " + e.getMessage(), e);
        }
    }

    private void validateHeaders(List<String> actualHeaders) {
        Set<String> present = Set.copyOf(actualHeaders);
        List<String> missing = REQUIRED_HEADERS.stream()
                .filter(h -> !present.contains(h))
                .toList();
        if (!missing.isEmpty()) {
            throw new CsvParseException(
                    "Invalid Capitec CSV header. Missing columns: " + String.join(", ", missing));
        }
    }

    private EntryType classifyEntryType(
            boolean isFeeColumn,
            long amountCents,
            String description,
            String originalDescription,
            String bankParentCategory,
            String bankCategory) {
        if (isFeeColumn || "Fees".equalsIgnoreCase(bankCategory) || "Fees".equalsIgnoreCase(bankParentCategory)) {
            return EntryType.FEE;
        }

        String descUpper = (description + " " + originalDescription).toUpperCase(Locale.ROOT);
        boolean isInternalTransfer = "Transfer".equalsIgnoreCase(bankCategory)
                || "Transfer".equalsIgnoreCase(bankParentCategory)
                || descUpper.contains("LIVE BETTER")
                || descUpper.contains("ROUND-UP TRANSFER")
                || descUpper.contains("MY SAVINGS");

        if (isInternalTransfer) {
            return amountCents >= 0 ? EntryType.TRANSFER_IN : EntryType.TRANSFER_OUT;
        }

        if (amountCents > 0
                && ("Refunds".equalsIgnoreCase(bankCategory) || "Refunds".equalsIgnoreCase(bankParentCategory))) {
            return EntryType.REFUND;
        }

        return amountCents >= 0 ? EntryType.INCOME : EntryType.EXPENSE;
    }

    private LocalDate parsePostingDate(String raw, long recordNumber) {
        try {
            return LocalDate.parse(raw, POSTING_DATE_FMT);
        } catch (DateTimeParseException e) {
            throw new CsvParseException("Invalid Posting Date '" + raw + "' at row " + recordNumber, e);
        }
    }

    private LocalDateTime parseTransactionDateTime(String raw, LocalDate fallbackDate, long recordNumber) {
        if (raw.isEmpty()) {
            return fallbackDate.atStartOfDay();
        }
        try {
            return LocalDateTime.parse(raw, TX_DATE_TIME_FMT);
        } catch (DateTimeParseException e) {
            try {
                return LocalDate.parse(raw, POSTING_DATE_FMT).atStartOfDay();
            } catch (DateTimeParseException ex) {
                throw new CsvParseException("Invalid Transaction Date '" + raw + "' at row " + recordNumber, ex);
            }
        }
    }

    private long parseCents(String raw, String column, long recordNumber) {
        try {
            String cleaned = raw.replace(",", "").replace(" ", "");
            return new BigDecimal(cleaned).movePointRight(2).longValueExact();
        } catch (NumberFormatException | ArithmeticException e) {
            throw new CsvParseException("Invalid numeric value '" + raw + "' in column " + column + " at row " + recordNumber, e);
        }
    }

    private String safeGet(CSVRecord record, String column) {
        String val = record.get(column);
        return val == null ? "" : val.trim();
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
