package com.randsafe.web.dto;

import java.util.List;

public record AiOrganiseResponse(
        String provider,
        String modelName,
        int merchantsAnalysed,
        int rulesCreated,
        int transactionsUpdated,
        List<OrganisedMerchant> changes) {

    public record OrganisedMerchant(
            String merchant,
            String categorySlug,
            String categoryName,
            int matchingTransactions,
            String reason) {}
}
