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
import { useAppConfig } from '@/src/context/AppConfigContext';
import { Colors } from '@/src/theme/colors';
import { formatCycleLabel, formatZar } from '@/src/utils/format';

const PERIOD_OPTIONS = [3, 6, 12] as const;
const CUT_PRESETS = [20, 35, 50, 75] as const;

export default function InsightsScreen() {
  const { apiConfig, isHydrated, dataVersion } = useAppConfig();

  const [months, setMonths] = useState<number>(12);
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
        const res = await getAnalyticsSummary(apiConfig, undefined, months);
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
    [apiConfig, isHydrated, months]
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
          t.essentialCents + t.wantsCents + t.feesCents,
          t.incomeCents,
        ])
      )
    : 100_000;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadAnalytics(true)}
            tintColor={Colors.emerald}
          />
        }>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Insights</Text>
            <Text style={styles.subtitle}>
              Money Leaks &amp; What You Could Have Saved
            </Text>
          </View>
          <View style={styles.periodRow}>
            {PERIOD_OPTIONS.map((m) => {
              const active = months === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMonths(m)}
                  style={[styles.periodChip, active && styles.periodChipActive]}>
                  <Text
                    style={[
                      styles.periodText,
                      active && styles.periodTextActive,
                    ]}>
                    {m}M
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {loading && !data && (
          <View style={styles.centerCard}>
            <ActivityIndicator color={Colors.emerald} size="large" />
            <Text style={styles.mutedText}>Crunching Capitec history...</Text>
          </View>
        )}

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {data && (
          <>
            {/* Sting Report Card */}
            <View style={styles.stingCard}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.stingEyebrow}>WHAT YOU COULD HAVE SAVED</Text>
                <Text style={styles.stingWindow}>{months}M WINDOW</Text>
              </View>

              <Text style={styles.stingAmount}>
                {formatZar(data.stingReport.missedSavingsCents, {
                  wholeRands: true,
                })}
              </Text>
              <Text style={styles.stingHeadline}>
                {data.stingReport.headline}
              </Text>

              <View style={styles.stingGrid}>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>Wants Spent</Text>
                  <Text style={[styles.statValue, { color: Colors.redLight }]}>
                    {formatZar(data.stingReport.totalWantsPeriodCents, {
                      wholeRands: true,
                    })}
                  </Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>Bank Fees</Text>
                  <Text style={[styles.statValue, { color: Colors.amberLight }]}>
                    {formatZar(data.stingReport.totalFeesPeriodCents)}
                  </Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>Actual Saved</Text>
                  <Text style={[styles.statValue, { color: Colors.emeraldLight }]}>
                    {formatZar(data.stingReport.actualSavedPeriodCents, {
                      wholeRands: true,
                    })}
                  </Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>Responsible Target</Text>
                  <Text style={styles.statValue}>
                    {formatZar(data.stingReport.responsibleSaveTargetPeriodCents, {
                      wholeRands: true,
                    })}
                  </Text>
                </View>
              </View>

              {/* What-If Interactive Cut Simulator */}
              <View style={styles.whatIfBox}>
                <View style={styles.whatIfHeader}>
                  <Text style={styles.whatIfTitle}>
                    What-If: Cut Wants by {cutPct}%
                  </Text>
                  <View style={styles.stepperRow}>
                    <Pressable
                      onPress={() => setCutPct((p) => Math.max(5, p - 5))}
                      style={styles.stepBtn}>
                      <Text style={styles.stepBtnText}>-5%</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setCutPct((p) => Math.min(95, p + 5))}
                      style={styles.stepBtn}>
                      <Text style={styles.stepBtnText}>+5%</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.presetRow}>
                  {CUT_PRESETS.map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => setCutPct(p)}
                      style={[
                        styles.presetChip,
                        cutPct === p && styles.presetChipActive,
                      ]}>
                      <Text
                        style={[
                          styles.presetText,
                          cutPct === p && styles.presetTextActive,
                        ]}>
                        -{p}% Wants
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.whatIfResult}>
                  Frees up{' '}
                  <Text style={styles.whatIfHighlight}>
                    {formatZar(whatIfPeriodSavedCents, { wholeRands: true })}
                  </Text>{' '}
                  in this window (~
                  <Text style={styles.whatIfHighlight}>
                    {formatZar(whatIfAnnualizedSavedCents, { wholeRands: true })}
                    /year
                  </Text>
                  )
                </Text>
              </View>
            </View>

            {/* Money Leaks Card */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Money Leaks Detector</Text>
              <View style={styles.leaksMetricsRow}>
                <View style={styles.leakTile}>
                  <Text style={styles.leakVal}>
                    {formatZar(data.moneyLeaks.smallSwipesUnderR50TotalCents, {
                      wholeRands: true,
                    })}
                  </Text>
                  <Text style={styles.leakLbl}>
                    {data.moneyLeaks.smallSwipesCount} swipes &lt; R50
                  </Text>
                </View>
                <View style={styles.leakTile}>
                  <Text style={[styles.leakVal, { color: Colors.redLight }]}>
                    {formatZar(data.moneyLeaks.bankFeesTotalCents)}
                  </Text>
                  <Text style={styles.leakLbl}>Bank Fees</Text>
                </View>
                <View style={styles.leakTile}>
                  <Text style={[styles.leakVal, { color: Colors.violetLight }]}>
                    {formatZar(data.moneyLeaks.recurringAnnualizedCents, {
                      wholeRands: true,
                    })}
                  </Text>
                  <Text style={styles.leakLbl}>
                    Recurring /yr (
                    {formatZar(data.moneyLeaks.recurringMonthlyCents, {
                      wholeRands: true,
                    })}
                    /mo)
                  </Text>
                </View>
              </View>

              {data.moneyLeaks.topImpulseMerchants.length > 0 && (
                <View style={styles.merchantsList}>
                  <Text style={styles.sectionSubLabel}>
                    TOP WANTS MERCHANTS
                  </Text>
                  {data.moneyLeaks.topImpulseMerchants.map((m) => {
                    const topMax =
                      data.moneyLeaks.topImpulseMerchants[0].totalSpentCents ||
                      1;
                    const widthPct = Math.max(
                      6,
                      Math.round((m.totalSpentCents / topMax) * 100)
                    );
                    return (
                      <View key={m.merchant} style={styles.merchantRow}>
                        <View style={styles.merchantTop}>
                          <Text style={styles.merchantName} numberOfLines={1}>
                            {m.merchant}
                          </Text>
                          <Text style={styles.merchantMeta}>
                            {m.swipeCount}x •{' '}
                            {formatZar(m.totalSpentCents, { wholeRands: true })}
                          </Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${widthPct}%`,
                                backgroundColor: Colors.red,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Current Cycle Category Breakdown */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Category Breakdown ({formatCycleLabel(data.cycleKey)})
              </Text>
              {data.categoryBreakdown.length === 0 ? (
                <Text style={styles.mutedText}>
                  No spending recorded in {formatCycleLabel(data.cycleKey)} yet.
                </Text>
              ) : (
                data.categoryBreakdown.map((c) => (
                  <View key={c.category.id} style={styles.merchantRow}>
                    <View style={styles.merchantTop}>
                      <View style={styles.catLabelRow}>
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: c.category.colorHex },
                          ]}
                        />
                        <Text style={styles.merchantName}>
                          {c.category.name}
                        </Text>
                      </View>
                      <Text style={styles.merchantMeta}>
                        {formatZar(c.spentCents, { wholeRands: true })} (
                        {c.percentOfTotal.toFixed(0)}%)
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${Math.min(100, Math.max(4, c.percentOfTotal))}%`,
                            backgroundColor: c.category.colorHex,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* Multi-Month Trend Chart */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Payday Cycle Trends</Text>
              <View style={styles.legendRow}>
                <LegendDot color={Colors.cyan} label="Essential" />
                <LegendDot color={Colors.red} label="Wants + Fees" />
                <LegendDot color={Colors.emerald} label="Saved" />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chartScroll}>
                {data.monthlyTrends.map((t) => {
                  const essH = Math.round(
                    (t.essentialCents / maxTrendBarCents) * 100
                  );
                  const wantH = Math.round(
                    ((t.wantsCents + t.feesCents) / maxTrendBarCents) * 100
                  );
                  const savH = Math.round(
                    (t.savedCents / maxTrendBarCents) * 100
                  );
                  return (
                    <View key={t.cycleKey} style={styles.chartCol}>
                      <View style={styles.barsGroup}>
                        <View
                          style={[
                            styles.vBar,
                            {
                              height: Math.max(3, essH),
                              backgroundColor: Colors.cyan,
                            },
                          ]}
                        />
                        <View
                          style={[
                            styles.vBar,
                            {
                              height: Math.max(3, wantH),
                              backgroundColor: Colors.red,
                            },
                          ]}
                        />
                        <View
                          style={[
                            styles.vBar,
                            {
                              height: Math.max(3, savH),
                              backgroundColor: Colors.emerald,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.chartMonth}>
                        {t.cycleKey.slice(2)}
                      </Text>
                      <Text style={styles.chartSub}>
                        {formatZar(t.wantsCents, { wholeRands: true })}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 6,
  },
  periodChip: {
    backgroundColor: Colors.card,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  periodChipActive: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
  },
  periodText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  periodTextActive: {
    color: Colors.emeraldLight,
  },
  centerCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  errorBox: {
    backgroundColor: Colors.redBg,
    borderColor: Colors.red,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  errorText: {
    color: Colors.redLight,
    fontSize: 13,
  },
  stingCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.red,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stingEyebrow: {
    color: Colors.redLight,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  stingWindow: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  stingAmount: {
    color: Colors.redLight,
    fontSize: 38,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.8,
  },
  stingHeadline: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  stingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statTile: {
    width: '48.5%',
    backgroundColor: Colors.cardElevated,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 2,
  },
  statLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  statValue: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  whatIfBox: {
    backgroundColor: Colors.cardElevated,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.emeraldBorder,
    gap: 8,
    marginTop: 2,
  },
  whatIfHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  whatIfTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 6,
  },
  stepBtn: {
    backgroundColor: Colors.chipBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stepBtnText: {
    color: Colors.emeraldLight,
    fontSize: 12,
    fontWeight: '700',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    backgroundColor: Colors.card,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  presetChipActive: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
  },
  presetText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  presetTextActive: {
    color: Colors.emeraldLight,
  },
  whatIfResult: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  whatIfHighlight: {
    color: Colors.emeraldLight,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  leaksMetricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  leakTile: {
    flex: 1,
    backgroundColor: Colors.cardElevated,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 2,
  },
  leakVal: {
    color: Colors.amberLight,
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  leakLbl: {
    color: Colors.textMuted,
    fontSize: 10,
  },
  merchantsList: {
    gap: 8,
    marginTop: 4,
  },
  sectionSubLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  merchantRow: {
    gap: 4,
  },
  merchantTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  catLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  merchantName: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  merchantMeta: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 7,
    backgroundColor: Colors.cardElevated,
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendText: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  chartScroll: {
    gap: 14,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
  chartCol: {
    alignItems: 'center',
    width: 54,
    gap: 4,
  },
  barsGroup: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 105,
    gap: 3,
  },
  vBar: {
    width: 10,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  chartMonth: {
    color: Colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  chartSub: {
    color: Colors.redLight,
    fontSize: 9,
    fontVariant: ['tabular-nums'],
  },
  mutedText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
});
