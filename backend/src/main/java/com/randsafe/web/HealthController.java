package com.randsafe.web;

import java.time.Instant;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HealthController {

    public record HealthResponse(String status, String app, String version, Instant timestamp) {}

    @GetMapping("/health")
    public HealthResponse health() {
        return new HealthResponse("ok", "randsafe", "0.1.0", Instant.now());
    }
}
