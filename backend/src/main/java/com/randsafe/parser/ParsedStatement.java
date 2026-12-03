package com.randsafe.parser;

import java.util.List;

public record ParsedStatement(
        String bankCode,
        String accountHash,
        int totalDataRows,
        int skippedZeroAmountRows,
        List<ParsedRow> rows) {}
