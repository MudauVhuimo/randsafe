package com.randsafe.web;

import com.randsafe.service.BudgetService;
import com.randsafe.web.dto.BudgetEnvelopeDto;
import com.randsafe.web.dto.BudgetSettingsDto;
import com.randsafe.web.dto.SafeToSpendResponse;
import com.randsafe.web.dto.UpdateBudgetSettingsRequest;
import com.randsafe.web.dto.UpsertEnvelopeRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class BudgetController {

    private final BudgetService budgetService;

    public BudgetController(BudgetService budgetService) {
        this.budgetService = budgetService;
    }

    @GetMapping("/budget/settings")
    public BudgetSettingsDto getSettings() {
        return budgetService.getSettings();
    }

    @PutMapping("/budget/settings")
    public BudgetSettingsDto updateSettings(@Valid @RequestBody UpdateBudgetSettingsRequest body) {
        return budgetService.updateSettings(body);
    }

    @GetMapping("/budget/envelopes")
    public List<BudgetEnvelopeDto> listEnvelopes(@RequestParam(required = false) String cycle) {
        return budgetService.listEnvelopes(cycle);
    }

    @PutMapping("/budget/envelopes")
    public BudgetEnvelopeDto upsertEnvelope(@Valid @RequestBody UpsertEnvelopeRequest body) {
        return budgetService.upsertEnvelope(body);
    }

    @DeleteMapping("/budget/envelopes/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEnvelope(@PathVariable Long id) {
        budgetService.deleteEnvelope(id);
    }

    @GetMapping("/dashboard/safe-to-spend")
    public SafeToSpendResponse safeToSpend(@RequestParam(required = false) String cycle) {
        return budgetService.computeSafeToSpend(cycle, LocalDate.now());
    }
}
