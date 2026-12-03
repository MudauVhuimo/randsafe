package com.randsafe.parser;

import java.io.InputStream;

/**
 * Strategy interface for bank statement CSV parsers.
 * Adding FNB, Standard Bank, Nedbank, or TymeBank requires implementing this interface.
 */
public interface BankStatementParser {
    String bankCode();

    ParsedStatement parse(InputStream csvStream);
}
