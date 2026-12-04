package com.randsafe.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.randsafe.domain.EntryType;
import com.randsafe.domain.SpendingGroup;
import com.randsafe.service.TransactionService;
import com.randsafe.web.dto.CategoryDto;
import com.randsafe.web.dto.PagedResponse;
import com.randsafe.web.dto.TransactionDto;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(TransactionController.class)
class TransactionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private TransactionService transactionService;

    private TransactionDto sampleTx(UUID id) {
        CategoryDto groceries = new CategoryDto(
                1L, "groceries", "Groceries", "#22C55E", "shopping-cart", SpendingGroup.ESSENTIAL, true, true);
        return new TransactionDto(
                id,
                LocalDate.of(2026, 11, 24),
                LocalDateTime.of(2026, 11, 24, 14, 30),
                "Checkers",
                "Checkers Braamfontein",
                "CHECKERS BRAAMFONTEIN",
                "Living",
                "Groceries",
                EntryType.EXPENSE,
                -18_550L,
                250_000L,
                false,
                false,
                true,
                groceries);
    }

    @Test
    void listTransactionsReturnsPagedResponse() throws Exception {
        UUID txId = UUID.randomUUID();
        when(transactionService.searchTransactions(
                        eq(LocalDate.of(2026, 11, 20)),
                        eq(LocalDate.of(2026, 12, 21)),
                        eq(1L),
                        eq(EntryType.EXPENSE),
                        eq(null),
                        eq(null),
                        eq("checkers"),
                        eq(null),
                        eq(null),
                        eq(null),
                        eq("date_desc"),
                        eq(0),
                        eq(20)))
                .thenReturn(new PagedResponse<>(List.of(sampleTx(txId)), 0, 20, 1, 1, -18_550L));

        mockMvc.perform(get("/api/v1/transactions")
                        .param("from", "2026-11-20")
                        .param("to", "2026-12-21")
                        .param("categoryId", "1")
                        .param("entryType", "EXPENSE")
                        .param("search", "checkers")
                        .param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].description").value("Checkers Braamfontein"))
                .andExpect(jsonPath("$.items[0].category.slug").value("groceries"));
    }

    @Test
    void patchCategoryUpdatesTransaction() throws Exception {
        UUID txId = UUID.randomUUID();
        when(transactionService.recategorise(eq(txId), any())).thenReturn(sampleTx(txId));

        mockMvc.perform(patch("/api/v1/transactions/" + txId + "/category")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":1,\"createRule\":true,\"rulePattern\":\"Checkers\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoryLocked").value(true))
                .andExpect(jsonPath("$.category.slug").value("groceries"));
    }

    @Test
    void patchCategoryWithMissingCategoryIdReturnsValidationProblemDetail() throws Exception {
        UUID txId = UUID.randomUUID();

        mockMvc.perform(patch("/api/v1/transactions/" + txId + "/category")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"createRule\":false}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Validation Error"));
    }

    @Test
    void patchIncomeBucketUpdatesDepositBucket() throws Exception {
        UUID txId = UUID.randomUUID();
        when(transactionService.updateIncomeBucket(eq(txId), eq("EXTRA"))).thenReturn(sampleTx(txId));

        mockMvc.perform(patch("/api/v1/transactions/" + txId + "/income-bucket")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bucket\":\"EXTRA\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(txId.toString()));
    }

    @Test
    void getTransactionByIdReturnsSingleTransaction() throws Exception {
        UUID txId = UUID.randomUUID();
        when(transactionService.getById(eq(txId))).thenReturn(sampleTx(txId));

        mockMvc.perform(get("/api/v1/transactions/" + txId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Checkers"));
    }
}
