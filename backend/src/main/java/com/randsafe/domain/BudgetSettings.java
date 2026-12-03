package com.randsafe.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "budget_settings")
public class BudgetSettings {

    public static final long SINGLETON_ID = 1L;

    @Id
    private Long id;

    @Column(name = "cycle_start_day", nullable = false)
    private int cycleStartDay;

    @Column(name = "adjust_weekend_to_previous_friday", nullable = false)
    private boolean adjustWeekendToPreviousFriday;

    @Enumerated(EnumType.STRING)
    @Column(name = "savings_intensity", nullable = false, length = 32)
    private SavingsIntensity savingsIntensity;

    @Column(name = "include_pending_in_safe_to_spend", nullable = false)
    private boolean includePendingInSafeToSpend;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected BudgetSettings() {}

    public Long getId() { return id; }
    public int getCycleStartDay() { return cycleStartDay; }
    public boolean isAdjustWeekendToPreviousFriday() { return adjustWeekendToPreviousFriday; }
    public SavingsIntensity getSavingsIntensity() { return savingsIntensity; }
    public boolean isIncludePendingInSafeToSpend() { return includePendingInSafeToSpend; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void update(
            int cycleStartDay,
            boolean adjustWeekendToPreviousFriday,
            SavingsIntensity savingsIntensity,
            boolean includePendingInSafeToSpend) {
        this.cycleStartDay = cycleStartDay;
        this.adjustWeekendToPreviousFriday = adjustWeekendToPreviousFriday;
        this.savingsIntensity = savingsIntensity;
        this.includePendingInSafeToSpend = includePendingInSafeToSpend;
        this.updatedAt = Instant.now();
    }
}
