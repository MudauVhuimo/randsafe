import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getAnalyticsSummary } from '@/src/api/client';
import type {
  AnalyticsSummaryResponse,
  CategoryAverage,
  MonthlyTrend,
} from '@/src/api/types';
import {
  AnimatedProgressBar,
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  LiquidGlassSurface,
  SectionFooter,
  SectionHeader,
  SegmentedControl,
} from '@/src/components/AppleUI';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CoinsIcon,
  MinusIcon,
  OverAlertGlyph,
  PlusIcon,
  SubscriptionArcIcon,
} from '@/src/components/RandsafeIcons';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  formatCompactZar,
  formatCycleLabel,
  formatZar,
  shiftCycleKey,
} from '@/src/utils/format';

type PeriodOption = '3' | '6' | '12';
const PERIOD_SEGMENTS: { value: PeriodOption; label: string }[] = [
  { value: '3', label: '3 Months' },
  { value: '6', label: '6 Months' },
  { value: '12', label: '12 Months' },
];

const CUT_PRESETS = [20, 35, 50, 75] as const;

export default function InsightsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion } = useAppConfig();

  const [selectedCycle, setSelectedCycle] = useState<string | undefined>(
    undefined
  );
  const [period, setPeriod] = useState<PeriodOption>('12');
  const [cutPct, setCutPct] = useState<number>(35);
  const [data, setData] = useState<AnalyticsSummaryResponse | null>(null);
  const [focusedTrendKey, setFocusedTrendKey] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(
    async (isPull = false) => {
      if (!isHydrated) return;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await getAnalyticsSummary(
          apiConfig,
          selectedCycle,
          Number(period)
        );
        setData(res);
        setFocusedTrendKey(res.cycleKey);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load insights'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiConfig, isHydrated, period, selectedCycle]
  );

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, dataVersion]);

  const fixedAverages = data
    ? data.categoryAverages.filter((a) => a.fixedEssential)
    : [];
  const flexibleAverages = data
    ? data.categoryAverages.filter((a) => !a.fixedEssential)
    : [];
  const totalMonthlyAvgCents = data
    ? data.avgMonthlyEssentialCents + data.avgMonthlyDiscretionaryCents
    : 0;
  const fixedSharePct =
    totalMonthlyAvgCents > 0 && data
      ? Math.round((data.avgMonthlyEssentialCents / totalMonthlyAvgCents) * 100)
      : 0;
  const flexSharePct = totalMonthlyAvgCents > 0 ? 100 - fixedSharePct : 0;

  const whatIfPeriodSavedCents = data
    ? Math.round((data.stingReport.totalWantsPeriodCents * cutPct) / 100)
    : 0;
  const activeTrendMonths = data ? Math.max(1, data.cyclesWithData) : 1;
  const whatIfAnnualizedSavedCents = Math.round(
    (whatIfPeriodSavedCents / activeTrendMonths) * 12
  );

  const maxTrendBarCents = data
    ? Math.max(
        100_000,
        ...data.monthlyTrends.flatMap((t) => [
          t.essentialCents,
          t.wantsCents + t.feesCents,
          t.savedCents,
        ])
      )
    : 100_000;

  const focusedTrend: MonthlyTrend | null = data
    ? data.monthlyTrends.find((t) => t.cycleKey === focusedTrendKey) ??
      data.monthlyTrends[data.monthlyTrends.length - 1] ??
      null
    : null;

  const concreteExamples = data?.stingReport.concreteExamples ?? [];

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.groupedBg }]}
      edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadAnalytics(true)}
            tintColor={theme.tint}
          />
        }>
        {/* Header + Pure White Liquid Glass Month Switcher */}
        <View style={styles.headerRow}>
          <Text style={[styles.largeTitle, { color: theme.label }]}>
            Insights
          </Text>
          {data && (
            <LiquidGlassSurface style={styles.cycleControl}>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setSelectedCycle(shiftCycleKey(data.cycleKey, -1));
                }}
                hitSlop={10}
                style={styles.cycleIconBtn}>
                <ChevronLeftIcon size={12} color={theme.glassContent} />
              </Pressable>
              <Pressable
                onPress={() => {
                  if (selectedCycle) {
                    hapticSelection();
                    setSelectedCycle(undefined);
                  }
                }}>
                <Text
                  style={[styles.cycleLabel, { color: theme.glassContent }]}>
                  {formatCycleLabel(data.cycleKey)}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setSelectedCycle(shiftCycleKey(data.cycleKey, 1));
                }}
                hitSlop={10}
                style={styles.cycleIconBtn}>
                <ChevronRightIcon size={12} color={theme.glassContent} />
              </Pressable>
            </LiquidGlassSurface>
          )}
        </View>

        <SegmentedControl
          options={PERIOD_SEGMENTS}
          value={period}
          onChange={setPeriod}
        />

        {loading && !data && (
          <GroupedCard style={styles.loadingCard}>
            <ActivityIndicator color={theme.tint} />
            <Text style={[styles.subheadline, { color: theme.secondaryLabel }]}>
              Loading spending averages
            </Text>
          </GroupedCard>
        )}

        {error && (
          <GroupedCard style={styles.loadingCard}>
            <Text style={[styles.subheadline, { color: theme.destructive }]}>
              {error}
            </Text>
          </GroupedCard>
        )}

        {data && (
          <>
            {/* 1. FIXED VS FLEXIBLE MONTHLY AVERAGES */}
            <Animated.View entering={FadeIn.duration(260)}>
              <GroupedCard style={styles.avgSummaryCard}>
                <View style={styles.rowBetween}>
                  <Text
                    style={[
                      styles.subheadline,
                      { color: theme.secondaryLabel },
                    ]}>
                    Average monthly spend
                  </Text>
                  <Text
                    style={[styles.caption, { color: theme.tertiaryLabel }]}>
                    Across {Math.max(1, data.cyclesWithData)}{' '}
                    {data.cyclesWithData === 1 ? 'cycle' : 'cycles'}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.heroFigure,
                    styles.tabular,
                    { color: theme.label },
                  ]}>
                  {formatZar(totalMonthlyAvgCents, { wholeRands: true })}
                  <Text
                    style={[styles.heroUnit, { color: theme.secondaryLabel }]}>
                    {' '}
                    /mo
                  </Text>
                </Text>

                <View style={styles.splitBarTrack}>
                  <View
                    style={[
                      styles.splitSeg,
                      {
                        flex: Math.max(1, data.avgMonthlyEssentialCents),
                        backgroundColor: theme.tint,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.splitSeg,
                      {
                        flex: Math.max(1, data.avgMonthlyDiscretionaryCents),
                        backgroundColor: theme.destructive,
                      },
                    ]}
                  />
                </View>

                <View style={styles.rowBetween}>
                  <View style={styles.legendItem}>
                    <View
                      style={[styles.dot, { backgroundColor: theme.tint }]}
                    />
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.label },
                      ]}>
                      Fixed{' '}
                      {formatZar(data.avgMonthlyEssentialCents, {
                        wholeRands: true,
                      })}{' '}
                      ({fixedSharePct}%)
                    </Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: theme.destructive },
                      ]}
                    />
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.label },
                      ]}>
                      Flexible{' '}
                      {formatZar(data.avgMonthlyDiscretionaryCents, {
                        wholeRands: true,
                      })}{' '}
                      ({flexSharePct}%)
                    </Text>
                  </View>
                </View>
              </GroupedCard>
            </Animated.View>

            {/* Fixed Essentials Averages */}
            {fixedAverages.length > 0 && (
              <>
                <SectionHeader
                  title="Fixed essentials"
                  trailing={
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.tint, fontWeight: '600' },
                      ]}>
                      {formatZar(data.avgMonthlyEssentialCents, {
                        wholeRands: true,
                      })}
                      /mo
                    </Text>
                  }
                />
                <GroupedCard>
                  {fixedAverages.map((item, idx) => (
                    <React.Fragment key={item.category.id}>
                      {idx > 0 && <HairlineSeparator insetLeft={16} />}
                      <CategoryAverageRow
                        item={item}
                        totalCycles={Math.max(1, data.cyclesWithData)}
                        onPress={() => {
                          hapticSelection();
                          router.push({
                            pathname: '/drilldown',
                            params: {
                              title: item.category.name,
                              subtitle: `Avg ${formatZar(item.monthlyAverageCents, { wholeRands: true })}/mo across ${data.cyclesWithData} cycles`,
                              from: data.windowStart,
                              to: data.windowEnd,
                              categoryId: String(item.category.id),
                              sort: 'date_desc',
                            },
                          });
                        }}
                      />
                    </React.Fragment>
                  ))}
                </GroupedCard>
              </>
            )}

            {/* Flexible Averages */}
            {flexibleAverages.length > 0 && (
              <>
                <SectionHeader
                  title="Flexible · where to cut"
                  trailing={
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.destructive, fontWeight: '600' },
                      ]}>
                      {formatZar(data.avgMonthlyDiscretionaryCents, {
                        wholeRands: true,
                      })}
                      /mo
                    </Text>
                  }
                />
                <GroupedCard>
                  {flexibleAverages.map((item, idx) => (
                    <React.Fragment key={item.category.id}>
                      {idx > 0 && <HairlineSeparator insetLeft={16} />}
                      <CategoryAverageRow
                        item={item}
                        totalCycles={Math.max(1, data.cyclesWithData)}
                        onPress={() => {
                          hapticSelection();
                          router.push({
                            pathname: '/drilldown',
                            params: {
                              title: item.category.name,
                              subtitle: `Avg ${formatZar(item.monthlyAverageCents, { wholeRands: true })}/mo · This cycle ${formatZar(item.currentCycleCents, { wholeRands: true })}`,
                              from: data.windowStart,
                              to: data.windowEnd,
                              categoryId: String(item.category.id),
                              sort: 'date_desc',
                            },
                          });
                        }}
                      />
                    </React.Fragment>
                  ))}
                </GroupedCard>
                <SectionFooter text="Tap any category to inspect its exact transactions." />
              </>
            )}

            {/* 2. MONTHLY TRENDS CHART */}
            <SectionHeader title="Monthly trends" />
            <GroupedCard style={styles.chartCard}>
              {focusedTrend && (
                <View
                  style={[
                    styles.trendInspector,
                    { backgroundColor: theme.groupedBg },
                  ]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.headline, { color: theme.label }]}>
                      {formatCycleLabel(focusedTrend.cycleKey)}
                    </Text>
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.secondaryLabel },
                      ]}>
                      Funds{' '}
                      {formatZar(focusedTrend.incomeCents, { wholeRands: true })}
                    </Text>
                  </View>
                  <View style={styles.inspectorRow}>
                    <InspectorChip
                      color={theme.tint}
                      label="Fixed"
                      value={formatZar(focusedTrend.essentialCents, {
                        wholeRands: true,
                      })}
                    />
                    <InspectorChip
                      color={theme.destructive}
                      label="Wants"
                      value={formatZar(
                        focusedTrend.wantsCents + focusedTrend.feesCents,
                        { wholeRands: true }
                      )}
                    />
                    <InspectorChip
                      color={theme.positive}
                      label="Saved"
                      value={formatZar(focusedTrend.savedCents, {
                        wholeRands: true,
                      })}
                    />
                  </View>
                </View>
              )}

              <View style={styles.chartFrame}>
                <View style={styles.yGuides} pointerEvents="none">
                  <GuideLine
                    label={formatCompactZar(maxTrendBarCents)}
                    color={theme.separator}
                    textColor={theme.tertiaryLabel}
                  />
                  <GuideLine
                    label={formatCompactZar(maxTrendBarCents / 2)}
                    color={theme.separator}
                    textColor={theme.tertiaryLabel}
                  />
                  <GuideLine
                    label="R0"
                    color={theme.separator}
                    textColor={theme.tertiaryLabel}
                  />
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chartScroll}>
                  {data.monthlyTrends.map((t) => {
                    const selected = focusedTrend?.cycleKey === t.cycleKey;
                    const essH = Math.round(
                      (t.essentialCents / maxTrendBarCents) * 110
                    );
                    const wantH = Math.round(
                      ((t.wantsCents + t.feesCents) / maxTrendBarCents) * 110
                    );
                    const savH = Math.round(
                      (t.savedCents / maxTrendBarCents) * 110
                    );
                    return (
                      <Pressable
                        key={t.cycleKey}
                        onPress={() => {
                          hapticSelection();
                          setFocusedTrendKey(t.cycleKey);
                        }}
                        style={[
                          styles.chartCol,
                          selected && {
                            backgroundColor: theme.tintSoft,
                            borderRadius: 10,
                          },
                        ]}>
                        <View style={styles.barsArea}>
                          <AnimatedTrendBar
                            height={Math.max(3, essH)}
                            color={theme.tint}
                          />
                          <AnimatedTrendBar
                            height={Math.max(3, wantH)}
                            color={theme.destructive}
                          />
                          <AnimatedTrendBar
                            height={Math.max(3, savH)}
                            color={theme.positive}
                          />
                        </View>
                        <Text
                          style={[
                            styles.chartMonth,
                            {
                              color: selected
                                ? theme.tint
                                : theme.secondaryLabel,
                              fontWeight: selected ? '700' : '500',
                            },
                          ]}>
                          {formatCycleLabel(t.cycleKey).slice(0, 3)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </GroupedCard>

            {/* 3. SAVINGS OPPORTUNITY — Concrete Real-Data Examples + Cut Wants Simulator */}
            <SectionHeader title="Savings opportunity" />
            <GroupedCard>
              <View style={styles.heroBlock}>
                <Text
                  style={[styles.subheadline, { color: theme.secondaryLabel }]}>
                  Missed savings ({period}M window)
                </Text>
                <Text
                  style={[
                    styles.heroFigure,
                    styles.tabular,
                    {
                      color:
                        data.stingReport.missedSavingsCents > 0
                          ? theme.label
                          : theme.positive,
                    },
                  ]}>
                  {formatZar(data.stingReport.missedSavingsCents, {
                    wholeRands: true,
                  })}
                </Text>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  {data.stingReport.headline}
                </Text>
              </View>

              {/* Real Concrete Examples from User's Own Data */}
              {concreteExamples.length > 0 && (
                <>
                  <HairlineSeparator insetLeft={0} />
                  <View style={styles.examplesSection}>
                    <Text
                      style={[
                        styles.caption,
                        { color: theme.secondaryLabel, fontWeight: '600' },
                      ]}>
                      Real-life trade-offs from your data
                    </Text>
                    {concreteExamples.map((ex, idx) => (
                      <React.Fragment key={ex.title}>
                        {idx > 0 && <HairlineSeparator insetLeft={0} />}
                        <View style={styles.exampleRow}>
                          <View style={styles.flexOne}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}>
                              {ex.title}
                            </Text>
                            <Text
                              style={[
                                styles.caption,
                                { color: theme.secondaryLabel },
                              ]}>
                              {ex.detail}
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text
                              style={[
                                styles.rowValue,
                                styles.tabular,
                                { color: theme.tint },
                              ]}>
                              +{formatZar(ex.monthlySavingsCents, { wholeRands: true })}
                              /mo
                            </Text>
                            <Text
                              style={[
                                styles.caption,
                                styles.tabular,
                                { color: theme.tertiaryLabel },
                              ]}>
                              {formatZar(ex.annualSavingsCents, { wholeRands: true })}
                              /yr
                            </Text>
                          </View>
                        </View>
                      </React.Fragment>
                    ))}
                  </View>
                </>
              )}

              <HairlineSeparator insetLeft={0} />

              {/* Interactive Cut Wants By X% Simulator */}
              <View style={styles.whatIfBlock}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.headline, { color: theme.label }]}>
                    Cut wants by {cutPct}%
                  </Text>
                  <View
                    style={[
                      styles.stepper,
                      { backgroundColor: theme.surfaceSecondary },
                    ]}>
                    <Pressable
                      onPress={() => {
                        hapticSelection();
                        setCutPct((p) => Math.max(5, p - 5));
                      }}
                      style={styles.stepperBtn}>
                      <MinusIcon size={14} color={theme.label} />
                    </Pressable>
                    <View
                      style={[
                        styles.stepperDivider,
                        { backgroundColor: theme.separator },
                      ]}
                    />
                    <Pressable
                      onPress={() => {
                        hapticSelection();
                        setCutPct((p) => Math.min(95, p + 5));
                      }}
                      style={styles.stepperBtn}>
                      <PlusIcon size={14} color={theme.label} />
                    </Pressable>
                  </View>
                </View>

                <AnimatedProgressBar
                  percent={cutPct}
                  color={theme.tint}
                  trackColor={theme.surfaceSecondary}
                  height={4}
                />

                <View style={styles.presetRow}>
                  {CUT_PRESETS.map((num) => {
                    const active = cutPct === num;
                    return (
                      <Pressable
                        key={num}
                        onPress={() => {
                          hapticSelection();
                          setCutPct(num);
                        }}
                        style={[
                          styles.presetPill,
                          {
                            backgroundColor: active
                              ? theme.tintSoft
                              : theme.surfaceSecondary,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.presetText,
                            {
                              color: active
                                ? theme.tint
                                : theme.secondaryLabel,
                            },
                          ]}>
                          -{num}%
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text
                  style={[
                    styles.subheadline,
                    styles.tabular,
                    { color: theme.secondaryLabel },
                  ]}>
                  Frees{' '}
                  <Text style={{ color: theme.tint, fontWeight: '700' }}>
                    {formatZar(whatIfPeriodSavedCents, { wholeRands: true })}
                  </Text>{' '}
                  over {period}M ·{' '}
                  <Text style={{ color: theme.tint, fontWeight: '700' }}>
                    {formatZar(whatIfAnnualizedSavedCents, { wholeRands: true })}
                    /year
                  </Text>
                </Text>
              </View>
            </GroupedCard>

            {/* 4. SPENDING LEAKS — Unboxed Custom SVG Icons */}
            <SectionHeader title="Spending leaks" />
            <GroupedCard>
              <LeakRow
                icon={<CoinsIcon size={19} color={theme.warning} />}
                title="Small swipes under R50"
                subtitle={`${data.moneyLeaks.smallSwipesCount} purchases`}
                value={formatZar(data.moneyLeaks.smallSwipesUnderR50TotalCents, {
                  wholeRands: true,
                })}
                onPress={() => {
                  hapticSelection();
                  router.push({
                    pathname: '/drilldown',
                    params: {
                      title: 'Swipes under R50',
                      subtitle: `Small impulse purchases (${period}M window)`,
                      from: data.windowStart,
                      to: data.windowEnd,
                      entryType: 'EXPENSE',
                      maxAbsAmountCents: '5000',
                      sort: 'date_desc',
                    },
                  });
                }}
              />
              <HairlineSeparator insetLeft={48} />
              <LeakRow
                icon={<OverAlertGlyph size={19} color={theme.destructive} />}
                title="Avoidable bank fees"
                subtitle="Insufficient funds and service fees"
                value={formatZar(data.moneyLeaks.bankFeesTotalCents)}
                onPress={() => {
                  hapticSelection();
                  router.push({
                    pathname: '/drilldown',
                    params: {
                      title: 'Bank fees',
                      subtitle: `Bank & insufficient funds fees (${period}M window)`,
                      from: data.windowStart,
                      to: data.windowEnd,
                      entryType: 'FEE',
                      sort: 'date_desc',
                    },
                  });
                }}
              />
              <HairlineSeparator insetLeft={48} />
              <LeakRow
                icon={<SubscriptionArcIcon size={19} color={theme.tint} />}
                title="Digital subscriptions"
                subtitle={`${formatZar(data.moneyLeaks.recurringMonthlyCents, { wholeRands: true })}/mo`}
                value={`${formatZar(data.moneyLeaks.recurringAnnualizedCents, { wholeRands: true })}/yr`}
                onPress={() => {
                  hapticSelection();
                  router.push({
                    pathname: '/drilldown',
                    params: {
                      title: 'Digital subscriptions',
                      subtitle: `Confirmed subscriptions (${period}M window)`,
                      from: data.windowStart,
                      to: data.windowEnd,
                      recurringOnly: 'true',
                      sort: 'date_desc',
                    },
                  });
                }}
              />
            </GroupedCard>

            {/* 5. DEDUPLICATED TOP WANTS MERCHANTS */}
            {data.moneyLeaks.topImpulseMerchants.length > 0 && (
              <>
                <SectionHeader title="Top wants merchants" />
                <GroupedCard>
                  {data.moneyLeaks.topImpulseMerchants.map((m, idx) => {
                    const topMax =
                      data.moneyLeaks.topImpulseMerchants[0].totalSpentCents ||
                      1;
                    const widthPct = Math.max(
                      6,
                      Math.round((m.totalSpentCents / topMax) * 100)
                    );
                    return (
                      <React.Fragment key={m.merchant}>
                        {idx > 0 && <HairlineSeparator insetLeft={16} />}
                        <Pressable
                          onPress={() => {
                            hapticSelection();
                            router.push({
                              pathname: '/drilldown',
                              params: {
                                title: m.merchant,
                                subtitle: `${m.swipeCount} purchases (${period}M window)`,
                                from: data.windowStart,
                                to: data.windowEnd,
                                displayName: m.merchant,
                                spendingGroup: 'WANT',
                                entryType: 'EXPENSE',
                                sort: 'date_desc',
                              },
                            });
                          }}
                          style={({ pressed }) => [
                            styles.barItemRow,
                            pressed && { backgroundColor: theme.surfaceTertiary },
                          ]}>
                          <View style={styles.rowBetween}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}
                              numberOfLines={1}>
                              {m.merchant}
                            </Text>
                            <View style={styles.rightChevronRow}>
                              <Text
                                style={[
                                  styles.rowValue,
                                  styles.tabular,
                                  { color: theme.label },
                                ]}>
                                {formatZar(m.totalSpentCents, {
                                  wholeRands: true,
                                })}
                              </Text>
                              <ChevronRightIcon
                                size={11}
                                color={theme.tertiaryLabel}
                              />
                            </View>
                          </View>
                          <AnimatedProgressBar
                            percent={widthPct}
                            color={theme.destructive}
                            trackColor={theme.surfaceSecondary}
                            height={4}
                          />
                          <Text
                            style={[
                              styles.caption,
                              { color: theme.tertiaryLabel },
                            ]}>
                            {m.swipeCount}{' '}
                            {m.swipeCount === 1 ? 'purchase' : 'purchases'}
                          </Text>
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </GroupedCard>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function CategoryAverageRow({
  item,
  totalCycles,
  onPress,
}: {
  item: CategoryAverage;
  totalCycles: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const overAvg =
    item.monthlyAverageCents > 0 &&
    item.currentCycleCents > item.monthlyAverageCents * 1.1;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.barItemRow,
        pressed && { backgroundColor: theme.surfaceTertiary },
      ]}>
      <View style={styles.rowBetween}>
        <View style={styles.catNameRow}>
          <View
            style={[styles.dot, { backgroundColor: item.category.colorHex }]}
          />
          <Text
            style={[styles.rowTitle, { color: theme.label }]}
            numberOfLines={1}>
            {item.category.name}
          </Text>
        </View>
        <View style={styles.rightChevronRow}>
          <Text
            style={[styles.rowValue, styles.tabular, { color: theme.label }]}>
            {formatZar(item.monthlyAverageCents, { wholeRands: true })}
            <Text style={{ color: theme.tertiaryLabel, fontWeight: '400' }}>
              /mo
            </Text>
          </Text>
          <ChevronRightIcon size={11} color={theme.tertiaryLabel} />
        </View>
      </View>

      <AnimatedProgressBar
        percent={Math.max(4, item.percentOfAvgSpend)}
        color={item.category.colorHex}
        trackColor={theme.surfaceSecondary}
        height={4}
      />

      <View style={styles.rowBetween}>
        <Text style={[styles.caption, { color: theme.tertiaryLabel }]}>
          {item.monthsPresent}/{totalCycles} cycles ·{' '}
          {item.percentOfAvgSpend.toFixed(0)}% of avg spend
        </Text>
        <Text
          style={[
            styles.caption,
            styles.tabular,
            {
              color: overAvg ? theme.destructive : theme.secondaryLabel,
              fontWeight: overAvg ? '600' : '400',
            },
          ]}>
          This cycle {formatZar(item.currentCycleCents, { wholeRands: true })}
        </Text>
      </View>
    </Pressable>
  );
}

function AnimatedTrendBar({ height, color }: { height: number; color: string }) {
  const h = useSharedValue(3);
  useEffect(() => {
    h.value = withTiming(height, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
  }, [height, h]);

  const style = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <Animated.View style={[styles.vBar, { backgroundColor: color }, style]} />
  );
}

function GuideLine({
  label,
  color,
  textColor,
}: {
  label: string;
  color: string;
  textColor: string;
}) {
  return (
    <View style={styles.guideRow}>
      <View style={[styles.guideLine, { backgroundColor: color }]} />
      <Text style={[styles.guideLabel, styles.tabular, { color: textColor }]}>
        {label}
      </Text>
    </View>
  );
}

function InspectorChip({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.inspectorItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.caption, { color: theme.secondaryLabel }]}>
        {label}
      </Text>
      <Text
        style={[
          styles.caption,
          styles.tabular,
          { color: theme.label, fontWeight: '700' },
        ]}>
        {value}
      </Text>
    </View>
  );
}

function LeakRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  value: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.leakRow,
        pressed && { backgroundColor: theme.surfaceTertiary },
      ]}>
      <View style={styles.iconSlot}>{icon}</View>
      <View style={styles.flexOne}>
        <Text style={[styles.rowTitle, { color: theme.label }]}>{title}</Text>
        <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
          {subtitle}
        </Text>
      </View>
      <View style={styles.rightChevronRow}>
        <Text style={[styles.rowValue, styles.tabular, { color: theme.label }]}>
          {value}
        </Text>
        <ChevronRightIcon size={11} color={theme.tertiaryLabel} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 116,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  largeTitle: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  cycleControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 6,
    height: 34,
    gap: 4,
    overflow: 'hidden',
  },
  cycleIconBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleLabel: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  loadingCard: {
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  avgSummaryCard: {
    padding: 18,
    gap: 10,
  },
  heroBlock: {
    padding: 18,
    gap: 6,
  },
  heroFigure: {
    fontSize: 38,
    fontWeight: '700',
    letterSpacing: -1.2,
  },
  heroUnit: {
    fontSize: 18,
    fontWeight: '500',
  },
  splitBarTrack: {
    flexDirection: 'row',
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
    gap: 3,
  },
  splitSeg: {
    height: '100%',
    borderRadius: 2,
  },
  examplesSection: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 2,
  },
  whatIfBlock: {
    padding: 16,
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rightChevronRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9,
    height: 32,
  },
  stepperBtn: {
    width: 38,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetPill: {
    flex: 1,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 13,
    fontWeight: '600',
  },
  leakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 58,
    gap: 14,
  },
  iconSlot: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barItemRow: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 7,
  },
  catNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  chartCard: {
    padding: 16,
    gap: 12,
  },
  trendInspector: {
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  inspectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  inspectorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chartFrame: {
    position: 'relative',
    minHeight: 146,
  },
  yGuides: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 4,
    height: 112,
    justifyContent: 'space-between',
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  guideLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  guideLabel: {
    fontSize: 10,
    minWidth: 32,
    textAlign: 'right',
  },
  chartScroll: {
    gap: 10,
    paddingRight: 42,
    paddingTop: 4,
  },
  chartCol: {
    alignItems: 'center',
    width: 48,
    paddingVertical: 4,
    gap: 6,
  },
  barsArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 110,
    gap: 3,
  },
  vBar: {
    width: 9,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  chartMonth: {
    fontSize: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headline: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  rowValue: {
    fontSize: 15,
    fontWeight: '600',
  },
  subheadline: {
    fontSize: 15,
    lineHeight: 21,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
  },
  caption: {
    fontSize: 12,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
