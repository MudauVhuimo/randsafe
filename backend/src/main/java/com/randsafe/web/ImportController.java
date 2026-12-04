package com.randsafe.web;

import com.randsafe.service.CsvImportService;
import com.randsafe.service.CsvImportService.ImportSummaryResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/imports")
public class ImportController {

    public record RawCsvImportRequest(
            String bank,
            String filename,
            @NotBlank(message = "CSV content must not be empty.") String csvContent) {}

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

    @PostMapping(value = "/csv/raw", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ImportSummaryResponse uploadRawCsv(@Valid @RequestBody RawCsvImportRequest body) {
        String bank = (body.bank() == null || body.bank().isBlank()) ? "CAPITEC" : body.bank();
        String filename = (body.filename() == null || body.filename().isBlank())
                ? "statement.csv"
                : body.filename();
        ByteArrayInputStream stream = new ByteArrayInputStream(
                body.csvContent().getBytes(StandardCharsets.UTF_8));
        return csvImportService.importCsv(bank, filename, stream);
    }

    @GetMapping
    public List<ImportSummaryResponse> listImports() {
        return csvImportService.listImportBatches();
    }
}
