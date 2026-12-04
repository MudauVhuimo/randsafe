package com.randsafe.service;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Cleans overly verbose South African Capitec bank strings into crisp, human-readable,
 * deduplicated brand names (merging chain branches like "KFC Braamfontein" + "KFC Hatfield" -> "KFC")
 * while preserving already-clean short names untouched. Raw bank strings remain preserved in the DB.
 */
public final class MerchantNameCleaner {

    private record ChainRule(String token, String canonicalName) {}

    // Order matters: more specific tokens (e.g. UBER EATS, UBER ONE) MUST precede generic ones (UBER)
    private static final List<ChainRule> KNOWN_CHAINS = List.of(
            // Digital subscriptions
            new ChainRule("YOUTUBE", "YouTube"),
            new ChainRule("GEMINI", "Google Gemini"),
            new ChainRule("GOOGLE ONE", "Google One"),
            new ChainRule("GOOGLE*ONE", "Google One"),
            new ChainRule("GOOGLE *GOOGLE", "Google One"),
            new ChainRule("GOOGLE STORAGE", "Google One"),
            new ChainRule("GOOGLE PLAY", "Google Play"),
            new ChainRule("NETFLIX", "Netflix"),
            new ChainRule("UBER ONE", "Uber One"),
            new ChainRule("UBER *ONE", "Uber One"),
            new ChainRule("UBER PASS", "Uber One"),
            new ChainRule("UBER *PASS", "Uber One"),
            new ChainRule("SPOTIFY", "Spotify"),
            new ChainRule("ICLOUD", "iCloud+"),
            new ChainRule("APPLE.COM/BILL", "Apple"),
            new ChainRule("SHOWMAX", "Showmax"),
            new ChainRule("DISNEY", "Disney+"),
            new ChainRule("PRIME VIDEO", "Prime Video"),
            new ChainRule("AMAZON PRIME", "Amazon Prime"),
            new ChainRule("CHATGPT", "ChatGPT"),
            new ChainRule("OPENAI", "OpenAI"),
            new ChainRule("CLAUDE", "Claude"),
            new ChainRule("ANTHROPIC", "Claude"),
            new ChainRule("CANVA", "Canva"),
            new ChainRule("MICROSOFT 365", "Microsoft 365"),
            new ChainRule("ADOBE", "Adobe"),
            new ChainRule("GITHUB", "GitHub"),
            new ChainRule("DSTV", "DStv"),
            // Takeaways & dining (Uber Eats before Uber!)
            new ChainRule("UBER EATS", "Uber Eats"),
            new ChainRule("UBER *EATS", "Uber Eats"),
            new ChainRule("MR D", "Mr D"),
            new ChainRule("KFC", "KFC"),
            new ChainRule("NANDO", "Nando's"),
            new ChainRule("MCDONALD", "McDonald's"),
            new ChainRule("DEBONAIRS", "Debonairs"),
            new ChainRule("STEERS", "Steers"),
            new ChainRule("CHICKEN LICKEN", "Chicken Licken"),
            new ChainRule("PEDROS", "Pedros"),
            new ChainRule("GALITOS", "Galito's"),
            new ChainRule("MOCHACHOS", "Mochachos"),
            new ChainRule("HUNGRY LION", "Hungry Lion"),
            new ChainRule("ROMAN", "Roman's Pizza"),
            new ChainRule("SPUR", "Spur"),
            new ChainRule("WIMPY", "Wimpy"),
            new ChainRule("KAUAI", "Kauai"),
            new ChainRule("VIDA E", "Vida e Caffè"),
            new ChainRule("STARBUCKS", "Starbucks"),
            new ChainRule("ROCOMAMAS", "RocoMamas"),
            new ChainRule("BURGER KING", "Burger King"),
            // Groceries
            new ChainRule("CHECKERS", "Checkers"),
            new ChainRule("PICK N PAY", "Pick n Pay"),
            new ChainRule("PNP ", "Pick n Pay"),
            new ChainRule("SHOPRITE", "Shoprite"),
            new ChainRule("WOOLWORTHS", "Woolworths"),
            new ChainRule("FOOD LOVER", "Food Lover's"),
            new ChainRule("BOXER", "Boxer"),
            new ChainRule("USAVE", "Usave"),
            new ChainRule("SPAR", "Spar"),
            // Transport
            new ChainRule("UBER", "Uber"),
            new ChainRule("BOLT", "Bolt"),
            new ChainRule("GAUTRAIN", "Gautrain"),
            new ChainRule("ENGEN", "Engen"),
            new ChainRule("SHELL", "Shell"),
            new ChainRule("TOTALENERGIES", "TotalEnergies"),
            new ChainRule("SASOL", "Sasol"),
            new ChainRule("ASTRON", "Astron Energy"),
            // Telco & Data
            new ChainRule("VODACOM", "Vodacom"),
            new ChainRule("MTN", "MTN"),
            new ChainRule("TELKOM", "Telkom"),
            new ChainRule("CELL C", "Cell C"),
            new ChainRule("RAIN ", "Rain"),
            // Shopping & Education & Entertainment
            new ChainRule("CLICKS", "Clicks"),
            new ChainRule("DIS-CHEM", "Dis-Chem"),
            new ChainRule("DISCHEM", "Dis-Chem"),
            new ChainRule("TAKEALOT", "Takealot"),
            new ChainRule("SUPERBALIST", "Superbalist"),
            new ChainRule("MR PRICE", "Mr Price"),
            new ChainRule("MRP ", "Mr Price"),
            new ChainRule("ACKERMANS", "Ackermans"),
            new ChainRule("PEP ", "Pep"),
            new ChainRule("COTTON ON", "Cotton On"),
            new ChainRule("SPORTSCENE", "Sportscene"),
            new ChainRule("SHEIN", "Shein"),
            new ChainRule("MAKRO", "Makro"),
            new ChainRule("PLAYSTATION", "PlayStation"),
            new ChainRule("STEAM", "Steam"),
            new ChainRule("STER-KINEKOR", "Ster-Kinekor"),
            new ChainRule("NU METRO", "Nu Metro"),
            new ChainRule("VAN SCHAIK", "Van Schaik"),
            new ChainRule("PNA ", "PNA"));

    private static final Pattern PENDING_PREFIX = Pattern.compile("^\\(Pending\\)\\s*", Pattern.CASE_INSENSITIVE);
    private static final Pattern CARD_SUFFIX = Pattern.compile("\\s*\\(Card\\s+\\d+\\)\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern POS_PREFIX = Pattern.compile(
            "^(POS\\s+Purchase|Card\\s+Purchase|Online\\s+Purchase|International\\s+Online\\s+Purchase|EFT\\s+Purchase|Debit\\s+Card\\s+Purchase)[:\\s-]+",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern SA_GATEWAY_PREFIX = Pattern.compile(
            "^(YOCO|IKHOKHA|PAYFAST|SNAPSCAN|ZAPPER|OZOW|PEACH|SUMUP|PAYSTACK|WIGROUP|PAYGATE|NETCASH|FNB\\s+SPEEDPOINT)\\s*[\\*:/-]+\\s*",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TRADING_AS_PREFIX = Pattern.compile("^.+?\\bT/A\\b\\s*", Pattern.CASE_INSENSITIVE);
    private static final Pattern LEGAL_SUFFIX = Pattern.compile(
            "\\s*(?:\\(PTY\\)\\s*LTD\\.?|PTY\\s*\\(?LTD\\)?\\.?|\\(PTY\\)|\\bCC\\b|\\bLIMITED\\b|\\bINC\\.?|\\bLLC\\b|\\bSA\\s*\\(PTY\\)).*$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern STORE_HASH = Pattern.compile("\\s+#\\d+\\b");
    private static final Pattern COUNTRY_TAIL = Pattern.compile("\\s+(ZA|ZAF|NL|US|GB|IE|LU|SG|DE)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern LONG_DIGITS = Pattern.compile("\\b\\d{4,}\\b");
    private static final Pattern CRYPTIC_TOKEN = Pattern.compile("(\\*|_|/|\\b\\d{3,}\\b|\\bPTY\\b|\\bLTD\\b|\\bPOS\\b|\\bEFT\\b)", Pattern.CASE_INSENSITIVE);
    private static final Pattern CITY_SUBURB_TAIL = Pattern.compile(
            "\\s+(JOHANNESBURG|PRETORIA|CAPE TOWN|BRAAMFONTEIN|SANDTON|HATFIELD|MENLYN|CENTURION|DURBAN|STELLENBOSCH|POLOKWANE|MIDRAND|ROSEBANK|SOWETO|RANDBURG|FOURWAYS|BELLVILLE|RONDEBOSCH|BROOKLYN|ARCADIA|SUNNYSIDE|PARKTOWN|LOS GATOS|AMSTERDAM|DUBLIN)$",
            Pattern.CASE_INSENSITIVE);

    private MerchantNameCleaner() {}

    public static String clean(String rawDescription, String originalDescription) {
        String base = rawDescription != null && !rawDescription.isBlank()
                ? rawDescription.trim()
                : (originalDescription == null ? "" : originalDescription.trim());
        if (base.isEmpty()) {
            return "Transaction";
        }

        String stripped = PENDING_PREFIX.matcher(base).replaceFirst("");
        stripped = CARD_SUFFIX.matcher(stripped).replaceFirst("").trim();
        String upper = stripped.toUpperCase(Locale.ROOT);
        String combinedUpper = (upper + " " + (originalDescription == null ? "" : originalDescription.toUpperCase(Locale.ROOT)));

        // 1. Clean verbose bank fees first (so "International Online Purchase Insufficient Funds Fee: Apple.com/bill"
        //    never gets mis-shortened to just "Apple")
        if (upper.contains("INSUFFICIENT FUNDS") || upper.contains("INSF. FUNDS") || upper.contains("INSF FUNDS")) {
            String target = extractAfterColon(stripped);
            if (!target.isEmpty()) {
                String cleanTarget = cleanChainOnly(target);
                return "Insf. Funds Fee · " + truncateClean(cleanTarget, 18);
            }
            return "Insf. Funds Fee";
        }
        if (upper.contains("MONTHLY ACCOUNT") && upper.contains("FEE")) {
            return "Monthly Account Fee";
        }
        if (upper.contains("SMS NOTIFICATION FEE") || upper.contains("NOTIFICATION FEE")) {
            return "Notification Fee";
        }

        // 2. Clean Capitec internal transfers & savings
        if (upper.contains("LIVE BETTER") || upper.contains("ROUND-UP")) {
            return "Live Better Round-Up";
        }
        if (upper.contains("TRANSFER RECEIVED FROM MY SAVINGS") || upper.contains("FROM MY SAVINGS")) {
            return "From My Savings";
        }
        if (upper.contains("TRANSFER TO MY SAVINGS") || upper.contains("TO MY SAVINGS")) {
            return "To My Savings";
        }

        // 3. Clean Capitec P2P & incoming payment boilerplate
        if (upper.startsWith("PAYMENT RECEIVED:")) {
            String detail = extractAfterColon(stripped);
            return detail.isEmpty() ? "Payment Received" : truncateClean(normalizeCasingIfShouty(detail), 30);
        }
        if (upper.startsWith("BANKING APP IMMEDIATE PAYMENT:") || upper.startsWith("BANKING APP PAYMENT:")) {
            String detail = extractAfterColon(stripped);
            return detail.isEmpty() ? "App Transfer" : "Transfer · " + truncateClean(normalizeCasingIfShouty(detail), 24);
        }
        if (upper.startsWith("PAYSHAP RECEIVED:")) {
            String detail = extractAfterColon(stripped);
            return detail.isEmpty() ? "PayShap Received" : "PayShap · " + truncateClean(normalizeCasingIfShouty(detail), 24);
        }
        if (upper.startsWith("PAYSHAP PAYMENT:") || upper.startsWith("PAYSHAP:")) {
            String detail = extractAfterColon(stripped);
            return detail.isEmpty() ? "PayShap Transfer" : "PayShap · " + truncateClean(normalizeCasingIfShouty(detail), 24);
        }
        if (upper.startsWith("BANKING APP CASH SENT") || upper.startsWith("SEND CASH")) {
            String detail = extractAfterColon(stripped);
            return detail.isEmpty() ? "Cash Sent" : "Cash Sent · " + truncateClean(normalizeCasingIfShouty(detail), 22);
        }
        if (upper.startsWith("REFUND:")) {
            String detail = extractAfterColon(stripped);
            return detail.isEmpty() ? "Refund" : "Refund · " + truncateClean(normalizeCasingIfShouty(detail), 24);
        }

        // 4. Canonical SA retail / dining / subscription chain merging (merges KFC Braamfontein + KFC Hatfield -> KFC)
        for (ChainRule rule : KNOWN_CHAINS) {
            if (upper.contains(rule.token()) || combinedUpper.contains(rule.token())) {
                return rule.canonicalName();
            }
        }

        // 5. General cleanup for non-chain merchants (strip SA payment gateways, legal noise, store codes)
        String cleaned = POS_PREFIX.matcher(stripped).replaceFirst("");
        cleaned = SA_GATEWAY_PREFIX.matcher(cleaned).replaceFirst("");
        if (cleaned.toUpperCase(Locale.ROOT).contains(" T/A ")) {
            String afterTa = TRADING_AS_PREFIX.matcher(cleaned).replaceFirst("").trim();
            if (afterTa.length() >= 3) {
                cleaned = afterTa;
            }
        }
        cleaned = LEGAL_SUFFIX.matcher(cleaned).replaceFirst("");
        cleaned = STORE_HASH.matcher(cleaned).replaceAll("");
        cleaned = COUNTRY_TAIL.matcher(cleaned).replaceFirst("");
        cleaned = LONG_DIGITS.matcher(cleaned).replaceAll("");
        cleaned = cleaned.replaceAll("\\s+", " ").trim();

        if (cleaned.length() > 22) {
            cleaned = CITY_SUBURB_TAIL.matcher(cleaned).replaceFirst("").trim();
        }
        cleaned = normalizeCasingIfShouty(cleaned);
        return cleaned.isEmpty() ? truncateClean(stripped, 32) : truncateClean(cleaned, 36);
    }

    /**
     * Returns true when a rule-cleaned name is still overly long or contains cryptic gateway/bank tokens
     * that benefit from Gemini AI shortening (without touching already-clean short brand names).
     */
    public static boolean needsAiNamingCleanup(String cleanedName, String rawDescription) {
        if (cleanedName == null || cleanedName.isBlank()) {
            return rawDescription != null && rawDescription.trim().length() > 20;
        }
        String trimmed = cleanedName.trim();
        // Skip already-canonical chain names and clean short labels
        for (ChainRule rule : KNOWN_CHAINS) {
            if (rule.canonicalName().equalsIgnoreCase(trimmed)) {
                return false;
            }
        }
        if (trimmed.startsWith("Insf. Funds Fee")
                || trimmed.equals("Monthly Account Fee")
                || trimmed.equals("Notification Fee")
                || trimmed.equals("Live Better Round-Up")
                || trimmed.equals("From My Savings")
                || trimmed.equals("To My Savings")) {
            return false;
        }
        if (trimmed.length() > 20) {
            return true;
        }
        if (CRYPTIC_TOKEN.matcher(trimmed).find()) {
            return true;
        }
        String[] words = trimmed.split("\\s+");
        return words.length >= 4;
    }

    private static String cleanChainOnly(String text) {
        String upper = text.toUpperCase(Locale.ROOT);
        for (ChainRule rule : KNOWN_CHAINS) {
            if (upper.contains(rule.token())) {
                return rule.canonicalName();
            }
        }
        return normalizeCasingIfShouty(text.trim());
    }

    private static String extractAfterColon(String s) {
        int idx = s.indexOf(':');
        if (idx < 0 || idx + 1 >= s.length()) {
            return "";
        }
        return s.substring(idx + 1).trim();
    }

    private static String normalizeCasingIfShouty(String text) {
        if (text == null || text.isBlank()) {
            return "";
        }
        String trimmed = text.trim();
        long letters = trimmed.chars().filter(Character::isLetter).count();
        long upperLetters = trimmed.chars().filter(Character::isUpperCase).count();
        // Only Title-Case if the string is mostly ALL CAPS (e.g. "CAMPUS BOOKSTORE") and longer than 4 chars
        if (letters >= 5 && (upperLetters * 1.0 / letters) >= 0.85) {
            String[] words = trimmed.toLowerCase(Locale.ROOT).split("\\s+");
            StringBuilder sb = new StringBuilder();
            for (String w : words) {
                if (w.isEmpty()) continue;
                if (!sb.isEmpty()) sb.append(' ');
                if (w.length() <= 3 && (w.equals("pty") || w.equals("ltd") || w.equals("atm") || w.equals("eft"))) {
                    sb.append(w.toUpperCase(Locale.ROOT));
                } else {
                    sb.append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
                }
            }
            return sb.toString();
        }
        return trimmed;
    }

    private static String truncateClean(String text, int maxLen) {
        if (text == null || text.length() <= maxLen) {
            return text == null ? "" : text;
        }
        int space = text.lastIndexOf(' ', maxLen - 1);
        if (space >= maxLen / 2) {
            return text.substring(0, space).trim();
        }
        return text.substring(0, maxLen).trim();
    }
}
