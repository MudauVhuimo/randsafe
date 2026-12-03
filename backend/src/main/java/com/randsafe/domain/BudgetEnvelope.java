package com.randsafe.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "budget_envelope")
public class BudgetEnvelope {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(name = "cycle_key", nullable = false, length = 16)
    private String cycleKey;

    @Column(name = "limit_cents", nullable = false)
    private long limitCents;

    @Column(name = "alert_threshold_pct", nullable = false)
    private int alertThresholdPct;

    protected BudgetEnvelope() {}

    public BudgetEnvelope(Category category, String cycleKey, long limitCents, int alertThresholdPct) {
        this.category = category;
        this.cycleKey = cycleKey;
        this.limitCents = limitCents;
        this.alertThresholdPct = alertThresholdPct;
    }

    public Long getId() { return id; }
    public Category getCategory() { return category; }
    public String getCycleKey() { return cycleKey; }
    public long getLimitCents() { return limitCents; }
    public int getAlertThresholdPct() { return alertThresholdPct; }

    public void update(long limitCents, int alertThresholdPct) {
        this.limitCents = limitCents;
        this.alertThresholdPct = alertThresholdPct;
    }
}
