package com.randsafe.service;

import com.randsafe.domain.EntryType;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class BankCategoryMapper {

    private static final Map<String, String> CAPITEC_CATEGORY_TO_SLUG = Map.ofEntries(
            Map.entry("groceries", "groceries"),
            Map.entry("takeaways", "takeaways-dining"),
            Map.entry("restaurants", "takeaways-dining"),
            Map.entry("food", "groceries"),
            Map.entry("fuel", "transport"),
            Map.entry("public transport", "transport"),
            Map.entry("other transport", "transport"),
            Map.entry("transport", "transport"),
            Map.entry("cellphone", "data-airtime"),
            Map.entry("internet", "data-airtime"),
            Map.entry("telephone", "data-airtime"),
            Map.entry("communication", "data-airtime"),
            Map.entry("digital subscriptions", "subscriptions"),
            Map.entry("education", "education"),
            Map.entry("clothing & shoes", "shopping-personal"),
            Map.entry("personal care", "shopping-personal"),
            Map.entry("online store", "shopping-personal"),
            Map.entry("furniture & appliances", "shopping-personal"),
            Map.entry("home maintenance", "shopping-personal"),
            Map.entry("household", "shopping-personal"),
            Map.entry("children & dependants", "shopping-personal"),
            Map.entry("other personal & family", "shopping-personal"),
            Map.entry("personal & family", "shopping-personal"),
            Map.entry("movies", "entertainment"),
            Map.entry("software/games", "entertainment"),
            Map.entry("betting/lottery", "entertainment"),
            Map.entry("holiday", "entertainment"),
            Map.entry("entertainment", "entertainment"),
            Map.entry("cash withdrawal", "cash-withdrawal"),
            Map.entry("cash", "cash-withdrawal"),
            Map.entry("fees", "bank-fees"),
            Map.entry("transfer", "savings-transfers"),
            Map.entry("allowance", "income-allowance"),
            Map.entry("payment received", "income-allowance"),
            Map.entry("interest", "income-allowance"),
            Map.entry("income", "income-allowance"),
            Map.entry("other income", "income-allowance"),
            Map.entry("refunds", "refunds"));

    public String resolveFallbackSlug(EntryType entryType, String bankCategory, String bankParentCategory) {
        return switch (entryType) {
            case FEE -> "bank-fees";
            case TRANSFER_IN, TRANSFER_OUT -> "savings-transfers";
            case INCOME -> "income-allowance";
            case REFUND -> "refunds";
            case EXPENSE -> {
                String mapped = lookup(bankCategory);
                if (mapped != null) {
                    yield mapped;
                }
                mapped = lookup(bankParentCategory);
                yield mapped != null ? mapped : "other";
            }
        };
    }

    private String lookup(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return CAPITEC_CATEGORY_TO_SLUG.get(raw.trim().toLowerCase(Locale.ROOT));
    }
}
