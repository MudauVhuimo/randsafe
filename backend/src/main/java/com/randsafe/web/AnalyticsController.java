package com.randsafe.web;

import com.randsafe.service.AnalyticsService;
import com.randsafe.web.dto.AnalyticsSummaryResponse;
import java.time.LocalDate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/summary")
    public AnalyticsSummaryResponse summary(
            @RequestParam(required = false) String cycle,
            @RequestParam(defaultValue = "12") int months) {
        return analyticsService.buildSummary(cycle, months, LocalDate.now());
    }
}
