package com.randsafe.domain;

public enum SavingsIntensity {
    BALANCED(40),
    FOCUSED(60),
    STRICT(75);

    private final int surplusSavePercent;

    SavingsIntensity(int surplusSavePercent) {
        this.surplusSavePercent = surplusSavePercent;
    }

    public int surplusSavePercent() {
        return surplusSavePercent;
    }
}
