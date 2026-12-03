package com.randsafe.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "category")
public class Category {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String slug;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "color_hex", nullable = false, length = 16)
    private String colorHex;

    @Column(name = "icon_name", nullable = false, length = 64)
    private String iconName;

    @Enumerated(EnumType.STRING)
    @Column(name = "spending_group", nullable = false, length = 32)
    private SpendingGroup spendingGroup;

    @Column(name = "counts_as_spending", nullable = false)
    private boolean countsAsSpending;

    @Column(name = "is_system", nullable = false)
    private boolean system;

    protected Category() {}

    public Long getId() { return id; }
    public String getSlug() { return slug; }
    public String getName() { return name; }
    public String getColorHex() { return colorHex; }
    public String getIconName() { return iconName; }
    public SpendingGroup getSpendingGroup() { return spendingGroup; }
    public boolean isCountsAsSpending() { return countsAsSpending; }
    public boolean isSystem() { return system; }
}
