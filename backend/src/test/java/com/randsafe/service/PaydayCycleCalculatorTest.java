package com.randsafe.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.randsafe.service.PaydayCycleCalculator.PaydayCycle;
import java.time.LocalDate;
import java.time.YearMonth;
import org.junit.jupiter.api.Test;

class PaydayCycleCalculatorTest {

    private final PaydayCycleCalculator calc = new PaydayCycleCalculator();

    @Test
    void shiftsWeekend22ndToPreviousFriday() {
        // 2026-08-22 is Saturday -> Friday 2026-08-21
        assertThat(calc.paydayForMonth(YearMonth.of(2026, 8), 22, true))
                .isEqualTo(LocalDate.of(2026, 8, 21));

        // 2026-11-22 is Sunday -> Friday 2026-11-20
        assertThat(calc.paydayForMonth(YearMonth.of(2026, 11), 22, true))
                .isEqualTo(LocalDate.of(2026, 11, 20));

        // 2026-10-22 is Thursday -> unchanged 2026-10-22
        assertThat(calc.paydayForMonth(YearMonth.of(2026, 10), 22, true))
                .isEqualTo(LocalDate.of(2026, 10, 22));

        // When weekend adjustment is disabled, Saturday stays 22nd
        assertThat(calc.paydayForMonth(YearMonth.of(2026, 8), 22, false))
                .isEqualTo(LocalDate.of(2026, 8, 22));
    }

    @Test
    void computesCycleDaysElapsedAndRemainingCorrectly() {
        PaydayCycle novCycle = new PaydayCycle(
                "2026-11",
                LocalDate.of(2026, 11, 20),
                LocalDate.of(2026, 12, 21),
                LocalDate.of(2026, 12, 22));

        assertThat(novCycle.totalDays()).isEqualTo(32);
        assertThat(novCycle.daysElapsed(LocalDate.of(2026, 11, 20))).isEqualTo(1);
        assertThat(novCycle.daysRemaining(LocalDate.of(2026, 11, 20))).isEqualTo(32);
        assertThat(novCycle.daysRemaining(LocalDate.of(2026, 12, 21))).isEqualTo(1);
        assertThat(novCycle.daysRemaining(LocalDate.of(2026, 12, 22))).isEqualTo(0);
    }
}
