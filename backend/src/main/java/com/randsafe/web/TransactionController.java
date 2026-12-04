package com.randsafe.web;

import com.randsafe.domain.EntryType;
import com.randsafe.domain.SpendingGroup;
import com.randsafe.service.TransactionService;
import com.randsafe.web.dto.PagedResponse;
import com.randsafe.web.dto.RecategoriseRequest;
import com.randsafe.web.dto.TransactionDto;
import com.randsafe.web.dto.UpdateIncomeBucketRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transactions")
public class TransactionController {

    private final TransactionService service;

    public TransactionController(TransactionService service) {
        this.service = service;
    }

    @GetMapping
    public PagedResponse<TransactionDto> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) EntryType entryType,
            @RequestParam(required = false) SpendingGroup spendingGroup,
            @RequestParam(required = false) String displayName,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean pendingOnly,
            @RequestParam(required = false) Boolean recurringOnly,
            @RequestParam(required = false) Long maxAbsAmountCents,
            @RequestParam(defaultValue = "date_desc") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return service.searchTransactions(
                from,
                to,
                categoryId,
                entryType,
                spendingGroup,
                displayName,
                search,
                pendingOnly,
                recurringOnly,
                maxAbsAmountCents,
                sort,
                page,
                size);
    }

    @GetMapping("/{id}")
    public TransactionDto getById(@PathVariable UUID id) {
        return service.getById(id);
    }

    @PatchMapping("/{id}/category")
    public TransactionDto updateCategory(
            @PathVariable UUID id, @Valid @RequestBody RecategoriseRequest body) {
        return service.recategorise(id, body);
    }

    @PatchMapping("/{id}/income-bucket")
    public TransactionDto updateIncomeBucket(
            @PathVariable UUID id, @Valid @RequestBody UpdateIncomeBucketRequest body) {
        return service.updateIncomeBucket(id, body.bucket());
    }
}
