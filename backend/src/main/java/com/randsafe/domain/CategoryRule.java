package com.randsafe.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "category_rule")
public class CategoryRule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Enumerated(EnumType.STRING)
    @Column(name = "match_field", nullable = false, length = 32)
    private RuleMatchField matchField;

    @Enumerated(EnumType.STRING)
    @Column(name = "match_type", nullable = false, length = 32)
    private RuleMatchType matchType;

    @Column(nullable = false, length = 255)
    private String pattern;

    @Column(nullable = false)
    private int priority;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected CategoryRule() {}

    public CategoryRule(
            Category category,
            RuleMatchField matchField,
            RuleMatchType matchType,
            String pattern,
            int priority,
            boolean active,
            Instant createdAt) {
        this.category = category;
        this.matchField = matchField;
        this.matchType = matchType;
        this.pattern = pattern;
        this.priority = priority;
        this.active = active;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public Category getCategory() { return category; }
    public RuleMatchField getMatchField() { return matchField; }
    public RuleMatchType getMatchType() { return matchType; }
    public String getPattern() { return pattern; }
    public int getPriority() { return priority; }
    public boolean isActive() { return active; }
    public Instant getCreatedAt() { return createdAt; }

    public void update(
            Category category,
            RuleMatchField matchField,
            RuleMatchType matchType,
            String pattern,
            int priority,
            boolean active) {
        this.category = category;
        this.matchField = matchField;
        this.matchType = matchType;
        this.pattern = pattern;
        this.priority = priority;
        this.active = active;
    }
}
