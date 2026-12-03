package com.randsafe.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "coach_insight_cache")
public class CoachInsightCache {

    @Id
    private UUID id;

    @Column(name = "cycle_key", nullable = false, length = 16)
    private String cycleKey;

    @Column(name = "import_batch_id")
    private UUID importBatchId;

    @Column(nullable = false, length = 32)
    private String provider;

    @Column(name = "model_name", nullable = false, length = 64)
    private String modelName;

    @Column(name = "payload_json", nullable = false, columnDefinition = "TEXT")
    private String payloadJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected CoachInsightCache() {}

    public CoachInsightCache(
            UUID id,
            String cycleKey,
            UUID importBatchId,
            String provider,
            String modelName,
            String payloadJson,
            Instant createdAt) {
        this.id = id;
        this.cycleKey = cycleKey;
        this.importBatchId = importBatchId;
        this.provider = provider;
        this.modelName = modelName;
        this.payloadJson = payloadJson;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public String getCycleKey() { return cycleKey; }
    public UUID getImportBatchId() { return importBatchId; }
    public String getProvider() { return provider; }
    public String getModelName() { return modelName; }
    public String getPayloadJson() { return payloadJson; }
    public Instant getCreatedAt() { return createdAt; }
}
