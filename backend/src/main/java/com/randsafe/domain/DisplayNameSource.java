package com.randsafe.domain;

public enum DisplayNameSource {
    RULE(0),
    AI(1),
    USER(2);

    private final int precedence;

    DisplayNameSource(int precedence) {
        this.precedence = precedence;
    }

    public boolean canOverwrite(DisplayNameSource current) {
        if (current == null) {
            return true;
        }
        return this.precedence >= current.precedence;
    }
}
