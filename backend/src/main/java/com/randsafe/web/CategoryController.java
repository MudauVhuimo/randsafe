package com.randsafe.web;

import com.randsafe.service.CategorisationService;
import com.randsafe.web.dto.CategoryDto;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/categories")
public class CategoryController {

    private final CategorisationService categorisationService;

    public CategoryController(CategorisationService categorisationService) {
        this.categorisationService = categorisationService;
    }

    @GetMapping
    public List<CategoryDto> listCategories() {
        return categorisationService.listCategories();
    }
}
