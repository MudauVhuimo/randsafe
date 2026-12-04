package com.randsafe.service;

import com.randsafe.domain.BudgetSettings;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class PaydayCycleCalculator {

    public record PaydayCycle(
            String cycleKey,
            LocalDate startDate,
            LocalDate endDateInclusive,
            LocalDate nextPayday) {

        public long totalDays() {
            return ChronoUnit.DAYS.between(startDate, nextPayday);
        }

        public long daysElapsed(LocalDate today) {
            if (today.isBefore(startDate)) {
                return 0;
            }
            if (!today.isBefore(nextPayday)) {
                return totalDays();
            }
            return ChronoUnit.DAYS.between(startDate, today) + 1;
        }

        public long daysRemaining(LocalDate today) {
            if (today.isBefore(startDate)) {
                return totalDays();
            }
            if (!today.isBefore(nextPayday)) {
                return 0;
            }
            return ChronoUnit.DAYS.between(today, nextPayday);
        }
    }

    public LocalDate paydayForMonth(YearMonth ym, int cycleStartDay, boolean adjustWeekendToPreviousFriday) {
        int clampedDay = Math.min(Math.max(1, cycleStartDay), ym.lengthOfMonth());
        LocalDate nominal = ym.atDay(clampedDay);
        if (!adjustWeekendToPreviousFriday) {
            return nominal;
        }
        if (nominal.getDayOfWeek() == DayOfWeek.SATURDAY) {
            return nominal.minusDays(1);
        }
        if (nominal.getDayOfWeek() == DayOfWeek.SUNDAY) {
            return nominal.minusDays(2);
        }
        return nominal;
    }

    public PaydayCycle cycleForDate(LocalDate today, BudgetSettings settings) {
        YearMonth currentMonth = YearMonth.from(today);
        LocalDate thisMonthPayday = paydayForMonth(
                currentMonth, settings.getCycleStartDay(), settings.isAdjustWeekendToPreviousFriday());

        YearMonth cycleMonth = today.isBefore(thisMonthPayday) ? currentMonth.minusMonths(1) : currentMonth;
        return cycleForMonth(cycleMonth, settings);
    }

    public PaydayCycle cycleForKey(String cycleKey, BudgetSettings settings) {
        YearMonth ym = YearMonth.parse(cycleKey.trim());
        return cycleForMonth(ym, settings);
    }

    public PaydayCycle cycleForMonth(YearMonth ym, BudgetSettings settings) {
        LocalDate start = paydayForMonth(
                ym, settings.getCycleStartDay(), settings.isAdjustWeekendToPreviousFriday());
        LocalDate nextPayday = paydayForMonth(
                ym.plusMonths(1), settings.getCycleStartDay(), settings.isAdjustWeekendToPreviousFriday());
        return new PaydayCycle(ym.toString(), start, nextPayday.minusDays(1), nextPayday);
    }

    public List<PaydayCycle> recentCycles(LocalDate referenceDate, int count, BudgetSettings settings) {
        int clamped = Math.min(Math.max(1, count), 24);
        PaydayCycle current = cycleForDate(referenceDate, settings);
        YearMonth currentYm = YearMonth.parse(current.cycleKey());

        List<PaydayCycle> result = new ArrayList<>(clamped);
        for (int i = clamped - 1; i >= 0; i--) {
            result.add(cycleForMonth(currentYm.minusMonths(i), settings));
        }
        return result;
    }
}
