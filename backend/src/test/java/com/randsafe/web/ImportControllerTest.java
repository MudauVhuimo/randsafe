package com.randsafe.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.randsafe.service.CsvImportService;
import com.randsafe.service.CsvImportService.ImportSummaryResponse;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ImportController.class)
class ImportControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CsvImportService csvImportService;

    @Test
    void uploadCsvReturnsCreatedWithSummary() throws Exception {
        UUID batchId = UUID.randomUUID();
        when(csvImportService.importCsv(eq("CAPITEC"), eq("nov.csv"), any()))
                .thenReturn(new ImportSummaryResponse(
                        batchId, "CAPITEC", "nov.csv", 11, 10, 0, 0, 1, 248_400L, 6_990L, 241_410L, Instant.now()));

        MockMultipartFile file = new MockMultipartFile(
                "file", "nov.csv", "text/csv", "Nr,Account\n1,123\n".getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/v1/imports/csv").file(file).param("bank", "CAPITEC"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.bankCode").value("CAPITEC"))
                .andExpect(jsonPath("$.importedRows").value(10))
                .andExpect(jsonPath("$.availableBalanceCents").value(241410))
                .andExpect(jsonPath("$.skippedZeroAmountRows").value(1));
    }

    @Test
    void uploadRawCsvReturnsCreatedWithSummary() throws Exception {
        UUID batchId = UUID.randomUUID();
        when(csvImportService.importCsv(eq("CAPITEC"), eq("capitec_12m.csv"), any()))
                .thenReturn(new ImportSummaryResponse(
                        batchId, "CAPITEC", "capitec_12m.csv", 120, 118, 2, 0, 0, 150_000L, 0L, 150_000L, Instant.now()));

        mockMvc.perform(post("/api/v1/imports/csv/raw")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bank\":\"CAPITEC\",\"filename\":\"capitec_12m.csv\",\"csvContent\":\"Nr,Account\\n1,123\\n\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.filename").value("capitec_12m.csv"))
                .andExpect(jsonPath("$.availableBalanceCents").value(150000))
                .andExpect(jsonPath("$.importedRows").value(118));
    }

    @Test
    void emptyFileReturnsBadRequestProblemDetail() throws Exception {
        MockMultipartFile empty = new MockMultipartFile("file", "empty.csv", "text/csv", new byte[0]);

        mockMvc.perform(multipart("/api/v1/imports/csv").file(empty))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Bad Request"));
    }
}
