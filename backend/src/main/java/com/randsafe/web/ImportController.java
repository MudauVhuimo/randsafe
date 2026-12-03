package com.randsafe.web;

import com.randsafe.service.CsvImportService;
import com.randsafe.service.CsvImportService.ImportSummaryResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/imports")
public class ImportController {

    private final CsvImportService csvImportService;

    public ImportController(CsvImportService csvImportService) {
        this.csvImportService = csvImportService;
    }

    @PostMapping(value = "/csv", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ImportSummaryResponse uploadCsv(
            @RequestParam(defaultValue = "CAPITEC") String bank,
            @RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Uploaded CSV file is empty.");
        }
        return csvImportService.importCsv(bank, file.getOriginalFilename(), file.getInputStream());
    }

    @GetMapping
    public List<ImportSummaryResponse> listImports() {
        return csvImportService.listImportBatches();
    }
}
