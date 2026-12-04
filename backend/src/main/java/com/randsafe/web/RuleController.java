package com.randsafe.web;

import com.randsafe.service.AiCategorisationService;
import com.randsafe.service.CategorisationService;
import com.randsafe.service.DataCleanupService;
import com.randsafe.web.dto.AiOrganiseResponse;
import com.randsafe.web.dto.CategoryRuleDto;
import com.randsafe.web.dto.ReapplyRulesResponse;
import com.randsafe.web.dto.UpsertRuleRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/rules")
public class RuleController {

    private final CategorisationService categorisation;
    private final AiCategorisationService aiCategorisation;
    private final DataCleanupService dataCleanup;

    public RuleController(
            CategorisationService categorisation,
            AiCategorisationService aiCategorisation,
            DataCleanupService dataCleanup) {
        this.categorisation = categorisation;
        this.aiCategorisation = aiCategorisation;
        this.dataCleanup = dataCleanup;
    }

    @GetMapping
    public List<CategoryRuleDto> listRules() {
        return categorisation.listRules();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryRuleDto createRule(@Valid @RequestBody UpsertRuleRequest body) {
        return categorisation.createRule(body);
    }

    @PutMapping("/{id}")
    public CategoryRuleDto updateRule(@PathVariable Long id, @Valid @RequestBody UpsertRuleRequest body) {
        return categorisation.updateRule(id, body);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteRule(@PathVariable Long id) {
        categorisation.deleteRule(id);
    }

    @PostMapping("/reapply")
    public ReapplyRulesResponse reapplyAll() {
        return dataCleanup.reapplyAllClean();
    }

    @PostMapping("/ai-organise")
    public AiOrganiseResponse aiOrganise() {
        return aiCategorisation.organiseUncategorised();
    }
}
