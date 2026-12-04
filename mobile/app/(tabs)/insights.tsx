import { SymbolView } from 'expo-symbols';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { getAnalyticsSummary } from '@/src/api/client';
import type { AnalyticsSummaryResponse } from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  IconBadge,
  SectionHeader,
  SegmentedControl,
} from '@/src/components/AppleUI';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import { formatCycleLabel, formatZar } from '@/src/utils/format';

type PeriodOption = '3' | '6' | '12';
const PERIOD_SEGMENTS: { value: PeriodOption; label: string }[] = [
  { value: '3', label: '3 Months' },
  { value: '6', label: '6 Months' },
  { value: '12', label: '12 Months' },
];

const CUT_PRESETS = ['20', '35', '50', '75'] as const;

export default function InsightsScreen() {
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion } = useAppConfig();

  const [period, setPeriod] = useState<PeriodOption>('12');
  const [cutPct, setCutPct] = useState<number>(35);
  const [data, setData] = useState<AnalyticsSummaryResponse | null>(null);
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
          undefined,
          Number(period)
        );
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load analytics'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiConfig, isHydrated, period]
  );

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, dataVersion]);

  const whatIfPeriodSavedCents = data
    ? Math.round((data.stingReport.totalWantsPeriodCents * cutPct) / 100)
    : 0;
  const activeTrendMonths = data
    ? Math.max(
        1,
        data.monthlyTrends.filter(
          (t) =>
            t.incomeCents > 0 ||
            t.essentialCents > 0 ||
            t.wantsCents > 0 ||
            t.feesCents > 0
        ).length
      )
    : 1;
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
        <Text style={[styles.largeTitle, { color: theme.label }]}>
          Insights
        </Text>

        <SegmentedControl
          options={PERIOD_SEGMENTS}
          value={period}
          onChange={setPeriod}
        />

        {loading && !data && (
          <GroupedCard style={styles.loadingCard}>
            <ActivityIndicator color={theme.tint} />
            <Text style={[styles.subheadline, { color: theme.secondaryLabel }]}>
              Loading spending history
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
            {/* Savings Gap & What-If Card — Calm Apple Card Typography */}
            <GroupedCard>
              <View style={styles.heroBlock}>
                <Text
                  style={[styles.subheadline, { color: theme.secondaryLabel }]}>
                  Missed savings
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

              <HairlineSeparator insetLeft={0} />

              <View style={styles.summaryRows}>
                <KeyValRow
                  label="Wants spent"
                  value={formatZar(data.stingReport.totalWantsPeriodCents, {
                    wholeRands: true,
                  })}
                  valueColor={theme.destructive}
                />
                <HairlineSeparator insetLeft={16} />
                <KeyValRow
                  label="Bank fees"
                  value={formatZar(data.stingReport.totalFeesPeriodCents)}
                  valueColor={theme.warning}
                />
                <HairlineSeparator insetLeft={16} />
                <KeyValRow
                  label="Actual saved"
                  value={formatZar(data.stingReport.actualSavedPeriodCents, {
                    wholeRands: true,
                  })}
                  valueColor={theme.positive}
                />
                <HairlineSeparator insetLeft={16} />
                <KeyValRow
                  label="Responsible target"
                  value={formatZar(
                    data.stingReport.responsibleSaveTargetPeriodCents,
                    { wholeRands: true }
                  )}
                  valueColor={theme.label}
                />
              </View>

              <HairlineSeparator insetLeft={0} />

              {/* Interactive What-If Simulator */}
              <View style={styles.whatIfBlock}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.headline, { color: theme.label }]}>
                    If you cut wants by {cutPct}%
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
                      <SymbolView
                        name={{ ios: 'minus', android: 'remove', web: 'remove' }}
                        tintColor={theme.label}
                        size={14}
                      />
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
                      <SymbolView
                        name={{ ios: 'plus', android: 'add', web: 'add' }}
                        tintColor={theme.label}
                        size={14}
                      />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.presetRow}>
                  {CUT_PRESETS.map((val) => {
                    const num = Number(val);
                    const active = cutPct === num;
                    return (
                      <Pressable
                        key={val}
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
                          {val}%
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
                  Keeps{' '}
                  <Text style={{ color: theme.tint, fontWeight: '600' }}>
                    {formatZar(whatIfPeriodSavedCents, { wholeRands: true })}
                  </Text>{' '}
                  over this period, or{' '}
                  <Text style={{ color: theme.tint, fontWeight: '600' }}>
                    {formatZar(whatIfAnnualizedSavedCents, { wholeRands: true })}
                    /year
                  </Text>
                  .
                </Text>
              </View>
            </GroupedCard>

            {/* Money Leaks — Inset Grouped List */}
            <SectionHeader title="Spending leaks" />
            <GroupedCard>
              <LeakRow
                icon={{
                  ios: 'creditcard',
                  android: 'credit_card',
                  web: 'credit_card',
                }}
                iconColor={theme.warning}
                iconBg={theme.warningSoft}
                title="Small swipes under R50"
                subtitle={`${data.moneyLeaks.smallSwipesCount} purchases`}
                value={formatZar(data.moneyLeaks.smallSwipesUnderR50TotalCents, {
                  wholeRands: true,
                })}
              />
              <HairlineSeparator insetLeft={60} />
              <LeakRow
                icon={{
                  ios: 'exclamationmark.triangle.fill',
                  android: 'warning',
                  web: 'warning',
                }}
                iconColor={theme.destructive}
                iconBg={theme.destructiveSoft}
                title="Avoidable bank fees"
                subtitle="Insufficient funds and service fees"
                value={formatZar(data.moneyLeaks.bankFeesTotalCents)}
              />
              <HairlineSeparator insetLeft={60} />
              <LeakRow
                icon={{ ios: 'repeat', android: 'repeat', web: 'repeat' }}
                iconColor={theme.blue}
                iconBg={theme.blueSoft}
                title="Recurring charges"
                subtitle={`${formatZar(data.moneyLeaks.recurringMonthlyCents, { wholeRands: true })}/month average`}
                value={`${formatZar(data.moneyLeaks.recurringAnnualizedCents, { wholeRands: true })}/yr`}
              />
            </GroupedCard>

            {/* Top Wants Merchants */}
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
                        <View style={styles.barItemRow}>
                          <View style={styles.rowBetween}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}
                              numberOfLines={1}>
                              {m.merchant}
                            </Text>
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
                          </View>
                          <View
                            style={[
                              styles.thinTrack,
                              { backgroundColor: theme.surfaceSecondary },
                            ]}>
                            <View
                              style={[
                                styles.thinFill,
                                {
                                  width: `${widthPct}%`,
                                  backgroundColor: theme.destructive,
                                },
                              ]}
                            />
                          </View>
                          <Text
                            style={[
                              styles.caption,
                              { color: theme.tertiaryLabel },
                            ]}>
                            {m.swipeCount}{' '}
                            {m.swipeCount === 1 ? 'purchase' : 'purchases'}
                          </Text>
                        </View>
                      </React.Fragment>
                    );
                  })}
                </GroupedCard>
              </>
            )}

            {/* Current Cycle Category Breakdown */}
            <SectionHeader
              title="By category"
              trailing={
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  {formatCycleLabel(data.cycleKey)}
                </Text>
              }
            />
            <GroupedCard>
              {data.categoryBreakdown.length === 0 ? (
                <View style={styles.loadingCard}>
                  <Text
                    style={[
                      styles.subheadline,
                      { color: theme.secondaryLabel },
                    ]}>
                    No spending recorded in {formatCycleLabel(data.cycleKey)}.
                  </Text>
                </View>
              ) : (
                data.categoryBreakdown.map((c, idx) => (
                  <React.Fragment key={c.category.id}>
                    {idx > 0 && <HairlineSeparator insetLeft={16} />}
                    <View style={styles.barItemRow}>
                      <View style={styles.rowBetween}>
                        <View style={styles.catNameRow}>
                          <View
                            style={[
                              styles.dot,
                              { backgroundColor: c.category.colorHex },
                            ]}
                          />
                          <Text
                            style={[styles.rowTitle, { color: theme.label }]}
                            numberOfLines={1}>
                            {c.category.name}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.rowValue,
                            styles.tabular,
                            { color: theme.label },
                          ]}>
                          {formatZar(c.spentCents, { wholeRands: true })}
                          <Text style={{ color: theme.tertiaryLabel }}>
                            {' '}
                            · {c.percentOfTotal.toFixed(0)}%
                          </Text>
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.thinTrack,
                          { backgroundColor: theme.surfaceSecondary },
                        ]}>
                        <View
                          style={[
                            styles.thinFill,
                            {
                              width: `${Math.min(100, Math.max(4, c.percentOfTotal))}%`,
                              backgroundColor: c.category.colorHex,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </React.Fragment>
                ))
              )}
            </GroupedCard>

            {/* Apple Health–Style Monthly Trends Bar Chart */}
            <SectionHeader title="Monthly trends" />
            <GroupedCard style={styles.chartCard}>
              <View style={styles.legendRow}>
                <LegendDot color={theme.blue} label="Essential" />
                <LegendDot color={theme.destructive} label="Wants" />
                <LegendDot color={theme.tint} label="Saved" />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chartScroll}>
                {data.monthlyTrends.map((t) => {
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
                    <View key={t.cycleKey} style={styles.chartCol}>
                      <View
                        style={[
                          styles.barsArea,
                          { borderBottomColor: theme.separator },
                        ]}>
                        <View
                          style={[
                            styles.vBar,
                            {
                              height: Math.max(3, essH),
                              backgroundColor: theme.blue,
                            },
                          ]}
                        />
                        <View
                          style={[
                            styles.vBar,
                            {
                              height: Math.max(3, wantH),
                              backgroundColor: theme.destructive,
                            },
                          ]}
                        />
                        <View
                          style={[
                            styles.vBar,
                            {
                              height: Math.max(3, savH),
                              backgroundColor: theme.tint,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          styles.chartMonth,
                          { color: theme.secondaryLabel },
                        ]}>
                        {formatCycleLabel(t.cycleKey).slice(0, 3)}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            </GroupedCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function KeyValRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.kvRow}>
      <Text style={[styles.subheadline, { color: theme.secondaryLabel }]}>
        {label}
      </Text>
      <Text
        style={[
          styles.rowValue,
          styles.tabular,
          { color: valueColor },
        ]}>
        {value}
      </Text>
    </View>
  );
}

function LeakRow({
  icon,
  iconColor,
  iconBg,
  title,
  subtitle,
  value,
}: {
  icon: React.ComponentProps<typeof SymbolView>['name'];
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle: string;
  value: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.leakRow}>
      <IconBadge name={icon} color={iconColor} backgroundColor={iconBg} />
      <View style={styles.flexOne}>
        <Text style={[styles.rowTitle, { color: theme.label }]}>{title}</Text>
        <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
          {subtitle}
        </Text>
      </View>
      <Text style={[styles.rowValue, styles.tabular, { color: theme.label }]}>
        {value}
      </Text>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.caption, { color: theme.secondaryLabel }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 112,
    gap: 12,
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  loadingCard: {
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  heroBlock: {
    padding: 20,
    gap: 6,
  },
  heroFigure: {
    fontSize: 42,
    fontWeight: '700',
    letterSpacing: -1.3,
  },
  summaryRows: {},
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    minHeight: 46,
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
    paddingVertical: 12,
    minHeight: 60,
    gap: 12,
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
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  thinTrack: {
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  thinFill: {
    height: '100%',
    borderRadius: 999,
  },
  chartCard: {
    padding: 16,
    gap: 12,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chartScroll: {
    gap: 16,
    paddingTop: 4,
  },
  chartCol: {
    alignItems: 'center',
    width: 44,
    gap: 6,
  },
  barsArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 114,
    gap: 3,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  vBar: {
    width: 9,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  chartMonth: {
    fontSize: 12,
    fontWeight: '500',
  },
  headline: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  rowTitle: {
    fontSize: 16,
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
