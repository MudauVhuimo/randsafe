package com.randsafe.web;

import com.randsafe.service.CoachService;
import com.randsafe.web.dto.CoachInsightResponse;
import java.time.LocalDate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/coach")
public class CoachController {

    private final CoachService coachService;

    public CoachController(CoachService coachService) {
        this.coachService = coachService;
    }

    @GetMapping("/insights")
    public CoachInsightResponse insights(
            @RequestParam(required = false) String cycle,
            @RequestParam(defaultValue = "false") boolean refresh) {
        return coachService.getInsights(cycle, refresh, LocalDate.now());
    }
}
