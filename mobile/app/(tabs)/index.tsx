import { useRouter } from 'expo-router';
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

import { getCoachInsights, getSafeToSpend } from '@/src/api/client';
import type {
  CoachInsightResponse,
  SafeToSpendResponse,
} from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  IconBadge,
  PrimaryButton,
  SectionHeader,
} from '@/src/components/AppleUI';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  formatCycleLabel,
  formatShortDate,
  formatZar,
  shiftCycleKey,
} from '@/src/utils/format';

export default function OverviewScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion } = useAppConfig();

  const [selectedCycle, setSelectedCycle] = useState<string | undefined>(
    undefined
  );
  const [dashboard, setDashboard] = useState<SafeToSpendResponse | null>(null);
  const [coach, setCoach] = useState<CoachInsightResponse | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCoach = useCallback(
    async (cycleKey?: string, forceRefresh = false) => {
      setLoadingCoach(true);
      try {
        const res = await getCoachInsights(apiConfig, cycleKey, forceRefresh);
        setCoach(res);
      } catch {
        // Keep core financial numbers visible if coach is unavailable
      } finally {
        setLoadingCoach(false);
      }
    },
    [apiConfig]
  );

  const loadDashboard = useCallback(
    async (cycleKey?: string, isPull = false) => {
      if (!isHydrated) return;
      if (isPull) setRefreshing(true);
      else setLoadingDash(true);
      setError(null);
      try {
        const dash = await getSafeToSpend(apiConfig, cycleKey);
        setDashboard(dash);
        void loadCoach(dash.cycleKey, false);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to reach Randsafe server'
        );
      } finally {
        setLoadingDash(false);
        setRefreshing(false);
      }
    },
    [apiConfig, isHydrated, loadCoach]
  );

  useEffect(() => {
    void loadDashboard(selectedCycle);
  }, [loadDashboard, selectedCycle, dataVersion]);

  function handleStepCycle(delta: number) {
    if (!dashboard) return;
    hapticSelection();
    setSelectedCycle(shiftCycleKey(dashboard.cycleKey, delta));
  }

  const hasTransactions =
    dashboard !== null &&
    (dashboard.cycleIncomeCents > 0 ||
      dashboard.totalSpentCents > 0 ||
      dashboard.currentBalanceCents !== 0);

  const spendablePoolCents = dashboard
    ? Math.max(1, dashboard.cycleIncomeCents - dashboard.autoSaveTargetCents)
    : 1;
  const spendProgressPct = dashboard
    ? Math.min(100, Math.round((dashboard.totalSpentCents / spendablePoolCents) * 100))
    : 0;
  const overBudget = dashboard ? dashboard.remainingBudgetCents < 0 : false;

  const intensityLabel = dashboard
    ? `${dashboard.savingsIntensity.charAt(0)}${dashboard.savingsIntensity
        .slice(1)
        .toLowerCase()} · ${dashboard.surplusSavePercent}%`
    : '';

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
            onRefresh={() => loadDashboard(selectedCycle, true)}
            tintColor={theme.tint}
          />
        }>
        {/* iOS Large Title Bar + Cycle Control */}
        <View style={styles.headerRow}>
          <Text style={[styles.largeTitle, { color: theme.label }]}>
            Overview
          </Text>
          <View
            style={[
              styles.cycleControl,
              { backgroundColor: theme.surface },
              theme.cardShadow,
            ]}>
            <Pressable
              onPress={() => handleStepCycle(-1)}
              hitSlop={10}
              style={styles.cycleIconBtn}>
              <SymbolView
                name={{
                  ios: 'chevron.left',
                  android: 'chevron_left',
                  web: 'chevron_left',
                }}
                tintColor={theme.tint}
                size={14}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                if (selectedCycle) {
                  hapticSelection();
                  setSelectedCycle(undefined);
                }
              }}
              hitSlop={6}>
              <Text style={[styles.cycleLabel, { color: theme.label }]}>
                {dashboard
                  ? formatCycleLabel(dashboard.cycleKey)
                  : selectedCycle ?? 'Current'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleStepCycle(1)}
              hitSlop={10}
              style={styles.cycleIconBtn}>
              <SymbolView
                name={{
                  ios: 'chevron.right',
                  android: 'chevron_right',
                  web: 'chevron_right',
                }}
                tintColor={theme.tint}
                size={14}
              />
            </Pressable>
          </View>
        </View>

        {selectedCycle && (
          <Pressable
            onPress={() => {
              hapticSelection();
              setSelectedCycle(undefined);
            }}
            style={styles.backToCurrentRow}>
            <Text style={[styles.backToCurrentText, { color: theme.tint }]}>
              Return to current payday cycle
            </Text>
          </Pressable>
        )}

        {loadingDash && !dashboard && (
          <GroupedCard style={styles.emptyCard}>
            <ActivityIndicator color={theme.tint} />
            <Text style={[styles.subheadline, { color: theme.secondaryLabel }]}>
              Loading cycle summary
            </Text>
          </GroupedCard>
        )}

        {error && (
          <GroupedCard style={styles.alertCard}>
            <View style={styles.alertHeader}>
              <IconBadge
                name={{
                  ios: 'exclamationmark.triangle.fill',
                  android: 'warning',
                  web: 'warning',
                }}
                color={theme.destructive}
                backgroundColor={theme.destructiveSoft}
                round
              />
              <View style={styles.flexOne}>
                <Text style={[styles.headline, { color: theme.label }]}>
                  Server unreachable
                </Text>
                <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  {error}
                </Text>
              </View>
            </View>
            <View style={styles.actionRow}>
              <View style={styles.flexOne}>
                <PrimaryButton
                  label="Retry"
                  tone="secondary"
                  onPress={() => loadDashboard(selectedCycle)}
                />
              </View>
              <View style={styles.flexOne}>
                <PrimaryButton
                  label="Server settings"
                  onPress={() => router.push('/settings')}
                />
              </View>
            </View>
          </GroupedCard>
        )}

        {dashboard && !hasTransactions && (
          <GroupedCard style={styles.emptyCard}>
            <IconBadge
              name={{
                ios: 'doc.badge.arrow.up',
                android: 'cloud_upload',
                web: 'cloud_upload',
              }}
              color={theme.tint}
              backgroundColor={theme.tintSoft}
              size={48}
              iconSize={22}
              round
            />
            <Text style={[styles.emptyTitle, { color: theme.label }]}>
              No statement for {formatCycleLabel(dashboard.cycleKey)}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.secondaryLabel }]}>
              Import a Capitec CSV file to calculate your daily allowance,
              payday split, and spending insights.
            </Text>
            <View style={styles.fullWidth}>
              <PrimaryButton
                label="Import Capitec CSV"
                onPress={() => router.push('/import')}
              />
            </View>
          </GroupedCard>
        )}

        {dashboard && (
          <>
            {/* Apple Card–Style Hero Balance Surface (Zero nested boxes) */}
            <GroupedCard>
              <View style={styles.heroBody}>
                <View style={styles.rowBetween}>
                  <Text
                    style={[
                      styles.subheadline,
                      { color: theme.secondaryLabel },
                    ]}>
                    Safe to spend today
                  </Text>
                  <Text
                    style={[
                      styles.footnote,
                      styles.tabular,
                      { color: theme.secondaryLabel },
                    ]}>
                    {dashboard.daysRemaining}d left ·{' '}
                    {formatShortDate(dashboard.nextPayday)}
                  </Text>
                </View>

                <View style={styles.heroFigureRow}>
                  <Text
                    style={[
                      styles.heroFigure,
                      {
                        color: overBudget ? theme.destructive : theme.label,
                      },
                    ]}>
                    {formatZar(dashboard.safeToSpendPerDayCents)}
                  </Text>
                  <Text
                    style={[styles.heroUnit, { color: theme.tertiaryLabel }]}>
                    /day
                  </Text>
                </View>

                <Text
                  style={[
                    styles.footnote,
                    styles.tabular,
                    {
                      color: overBudget
                        ? theme.destructive
                        : theme.secondaryLabel,
                    },
                  ]}>
                  {overBudget
                    ? `Over spendable pool by ${formatZar(Math.abs(dashboard.remainingBudgetCents))}`
                    : `${formatZar(dashboard.remainingBudgetCents)} left in pool · Balance ${formatZar(dashboard.currentBalanceCents)}`}
                </Text>

                {/* Clean Apple-style spend progress meter */}
                <View style={styles.meterWrap}>
                  <View
                    style={[
                      styles.meterTrack,
                      { backgroundColor: theme.surfaceSecondary },
                    ]}>
                    <View
                      style={[
                        styles.meterFill,
                        {
                          width: `${spendProgressPct}%`,
                          backgroundColor: overBudget
                            ? theme.destructive
                            : theme.tint,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.rowBetween}>
                    <Text
                      style={[
                        styles.caption,
                        styles.tabular,
                        { color: theme.tertiaryLabel },
                      ]}>
                      Day {dashboard.daysElapsed} of {dashboard.totalDays}
                    </Text>
                    <Text
                      style={[
                        styles.caption,
                        styles.tabular,
                        { color: theme.tertiaryLabel },
                      ]}>
                      {formatShortDate(dashboard.cycleStart)} –{' '}
                      {formatShortDate(dashboard.cycleEnd)}
                    </Text>
                  </View>
                </View>
              </View>

              <HairlineSeparator insetLeft={0} />

              {/* Clean 3-column tabular footer directly on the card */}
              <View style={styles.footerMetrics}>
                <View style={styles.footerCol}>
                  <Text
                    style={[styles.caption, { color: theme.secondaryLabel }]}>
                    Income
                  </Text>
                  <Text
                    style={[
                      styles.metricVal,
                      styles.tabular,
                      { color: theme.label },
                    ]}>
                    {formatZar(dashboard.cycleIncomeCents, { wholeRands: true })}
                  </Text>
                </View>
                <View
                  style={[
                    styles.verticalDivider,
                    { backgroundColor: theme.separator },
                  ]}
                />
                <View style={styles.footerCol}>
                  <Text
                    style={[styles.caption, { color: theme.secondaryLabel }]}>
                    Spent
                  </Text>
                  <Text
                    style={[
                      styles.metricVal,
                      styles.tabular,
                      { color: theme.label },
                    ]}>
                    {formatZar(dashboard.totalSpentCents, { wholeRands: true })}
                  </Text>
                </View>
                <View
                  style={[
                    styles.verticalDivider,
                    { backgroundColor: theme.separator },
                  ]}
                />
                <View style={styles.footerCol}>
                  <Text
                    style={[styles.caption, { color: theme.secondaryLabel }]}>
                    Save target
                  </Text>
                  <Text
                    style={[
                      styles.metricVal,
                      styles.tabular,
                      { color: theme.tint },
                    ]}>
                    {formatZar(dashboard.autoSaveTargetCents, {
                      wholeRands: true,
                    })}
                  </Text>
                </View>
              </View>
            </GroupedCard>

            {/* Payday Split — iOS Inset Grouped List */}
            <SectionHeader
              title="Payday plan"
              trailing={
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  {intensityLabel}
                </Text>
              }
            />
            <GroupedCard>
              <View style={styles.splitBarHeader}>
                <PaydaySplitBar
                  lockCents={dashboard.paydayPlan.lockInSavingsCents}
                  cardCents={dashboard.paydayPlan.keepOnCardCents}
                  cashCents={dashboard.paydayPlan.withdrawAsCashCents}
                />
              </View>
              <HairlineSeparator insetLeft={16} />
              <SplitRow
                icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
                iconColor={theme.tint}
                iconBg={theme.tintSoft}
                title="Lock in savings"
                subtitle={`Saved ${formatZar(dashboard.actualSavedCents, { wholeRands: true })} so far`}
                amount={formatZar(dashboard.paydayPlan.lockInSavingsCents, {
                  wholeRands: true,
                })}
              />
              <HairlineSeparator insetLeft={60} />
              <SplitRow
                icon={{
                  ios: 'creditcard.fill',
                  android: 'credit_card',
                  web: 'credit_card',
                }}
                iconColor={theme.blue}
                iconBg={theme.blueSoft}
                title="Keep on card"
                subtitle={`${formatZar(dashboard.paydayPlan.recurringSubscriptionsCents, { wholeRands: true })} recurring + R100 buffer`}
                amount={formatZar(dashboard.paydayPlan.keepOnCardCents, {
                  wholeRands: true,
                })}
              />
              <HairlineSeparator insetLeft={60} />
              <SplitRow
                icon={{
                  ios: 'banknote.fill',
                  android: 'payments',
                  web: 'payments',
                }}
                iconColor={theme.label}
                iconBg={theme.surfaceSecondary}
                title="Withdraw as cash"
                subtitle="Day-to-day spending cash"
                amount={formatZar(dashboard.paydayPlan.withdrawAsCashCents, {
                  wholeRands: true,
                })}
              />
            </GroupedCard>

            {/* Coach — Calm Editorial Apple Surface (Zero purple/violet) */}
            <SectionHeader
              title="Coach"
              trailing={
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    void loadCoach(dashboard.cycleKey, true);
                  }}
                  disabled={loadingCoach}
                  hitSlop={10}>
                  {loadingCoach ? (
                    <ActivityIndicator size="small" color={theme.tint} />
                  ) : (
                    <Text style={[styles.textAction, { color: theme.tint }]}>
                      Refresh
                    </Text>
                  )}
                </Pressable>
              }
            />
            <GroupedCard>
              {!coach && loadingCoach ? (
                <View style={styles.coachLoading}>
                  <ActivityIndicator size="small" color={theme.tint} />
                  <Text
                    style={[
                      styles.subheadline,
                      { color: theme.secondaryLabel },
                    ]}>
                    Reviewing cycle numbers
                  </Text>
                </View>
              ) : coach ? (
                <>
                  <View style={styles.coachVerdictWrap}>
                    <Text style={[styles.coachVerdict, { color: theme.label }]}>
                      {coach.verdict}
                    </Text>
                  </View>

                  {coach.moneyLeaks.length > 0 && (
                    <>
                      <HairlineSeparator insetLeft={16} />
                      <View style={styles.coachListBlock}>
                        {coach.moneyLeaks.map((leak, idx) => (
                          <View key={idx} style={styles.coachPointRow}>
                            <SymbolView
                              name={{
                                ios: 'exclamationmark.circle.fill',
                                android: 'error',
                                web: 'error',
                              }}
                              tintColor={theme.warning}
                              size={16}
                            />
                            <Text
                              style={[
                                styles.coachPointText,
                                { color: theme.secondaryLabel },
                              ]}>
                              {leak}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </>
                  )}

                  {coach.actionSteps.length > 0 && (
                    <>
                      <HairlineSeparator insetLeft={16} />
                      <View style={styles.coachListBlock}>
                        {coach.actionSteps.map((step, idx) => (
                          <View key={idx} style={styles.coachPointRow}>
                            <SymbolView
                              name={{
                                ios: 'checkmark.circle.fill',
                                android: 'check_circle',
                                web: 'check_circle',
                              }}
                              tintColor={theme.tint}
                              size={16}
                            />
                            <Text
                              style={[
                                styles.coachPointText,
                                { color: theme.label },
                              ]}>
                              {step}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </>
                  )}

                  <HairlineSeparator insetLeft={16} />
                  <View style={styles.coachFooter}>
                    <Text
                      style={[styles.caption, { color: theme.tertiaryLabel }]}>
                      {coach.provider === 'GEMINI_FREE_TIER'
                        ? `Gemini (${coach.modelName})`
                        : 'Local summary'}
                      {coach.cached ? ' · Cached' : ''}
                    </Text>
                  </View>
                </>
              ) : (
                <View style={styles.coachVerdictWrap}>
                  <Text
                    style={[
                      styles.subheadline,
                      { color: theme.secondaryLabel },
                    ]}>
                    Tap Refresh to generate advice for this cycle.
                  </Text>
                </View>
              )}
            </GroupedCard>

            {/* Category Spending Caps */}
            {dashboard.envelopes.length > 0 && (
              <>
                <SectionHeader
                  title="Spending caps"
                  trailing={
                    <Pressable
                      onPress={() => router.push('/settings')}
                      hitSlop={10}>
                      <Text style={[styles.textAction, { color: theme.tint }]}>
                        Manage
                      </Text>
                    </Pressable>
                  }
                />
                <GroupedCard>
                  {dashboard.envelopes.map((env, idx) => {
                    const barColor =
                      env.status === 'EXCEEDED'
                        ? theme.destructive
                        : env.status === 'WARNING'
                          ? theme.warning
                          : theme.tint;
                    return (
                      <React.Fragment key={env.envelopeId}>
                        {idx > 0 && <HairlineSeparator insetLeft={16} />}
                        <View style={styles.envelopeRow}>
                          <View style={styles.rowBetween}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}>
                              {env.category.name}
                            </Text>
                            <Text
                              style={[
                                styles.footnote,
                                styles.tabular,
                                { color: barColor, fontWeight: '600' },
                              ]}>
                              {formatZar(env.spentCents, { wholeRands: true })}{' '}
                              of{' '}
                              {formatZar(env.limitCents, { wholeRands: true })}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.capTrack,
                              { backgroundColor: theme.surfaceSecondary },
                            ]}>
                            <View
                              style={[
                                styles.capFill,
                                {
                                  width: `${Math.min(100, env.percentUsed)}%`,
                                  backgroundColor: barColor,
                                },
                              ]}
                            />
                          </View>
                        </View>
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

function PaydaySplitBar({
  lockCents,
  cardCents,
  cashCents,
}: {
  lockCents: number;
  cardCents: number;
  cashCents: number;
}) {
  const theme = useTheme();
  const total = lockCents + cardCents + cashCents;
  if (total <= 0) {
    return (
      <View
        style={[
          styles.splitBarTrack,
          { backgroundColor: theme.surfaceSecondary },
        ]}
      />
    );
  }
  return (
    <View style={styles.splitBarTrack}>
      {lockCents > 0 && (
        <View
          style={[
            styles.splitSeg,
            { flex: lockCents, backgroundColor: theme.tint },
          ]}
        />
      )}
      {cardCents > 0 && (
        <View
          style={[
            styles.splitSeg,
            { flex: cardCents, backgroundColor: theme.blue },
          ]}
        />
      )}
      {cashCents > 0 && (
        <View
          style={[
            styles.splitSeg,
            { flex: cashCents, backgroundColor: theme.tertiaryLabel },
          ]}
        />
      )}
    </View>
  );
}

function SplitRow({
  icon,
  iconColor,
  iconBg,
  title,
  subtitle,
  amount,
}: {
  icon: React.ComponentProps<typeof SymbolView>['name'];
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle: string;
  amount: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.splitRow}>
      <IconBadge name={icon} color={iconColor} backgroundColor={iconBg} />
      <View style={styles.flexOne}>
        <Text style={[styles.rowTitle, { color: theme.label }]}>{title}</Text>
        <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
          {subtitle}
        </Text>
      </View>
      <Text style={[styles.rowAmount, styles.tabular, { color: theme.label }]}>
        {amount}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  cycleControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 6,
    height: 36,
    gap: 4,
  },
  cycleIconBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleLabel: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
    paddingHorizontal: 2,
  },
  backToCurrentRow: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  backToCurrentText: {
    fontSize: 14,
    fontWeight: '500',
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 6,
  },
  fullWidth: {
    width: '100%',
  },
  alertCard: {
    padding: 16,
    gap: 14,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroBody: {
    padding: 20,
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroFigureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 2,
  },
  heroFigure: {
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: {
    fontSize: 19,
    fontWeight: '500',
    letterSpacing: -0.3,
  },
  meterWrap: {
    marginTop: 8,
    gap: 6,
  },
  meterTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 999,
  },
  footerMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  footerCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  verticalDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  splitBarHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  splitBarTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    gap: 2,
  },
  splitSeg: {
    height: '100%',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 60,
    gap: 12,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  rowAmount: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  coachLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    gap: 10,
  },
  coachVerdictWrap: {
    padding: 16,
  },
  coachVerdict: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  coachListBlock: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  coachPointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  coachPointText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  coachFooter: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  envelopeRow: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 8,
  },
  capTrack: {
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  capFill: {
    height: '100%',
    borderRadius: 999,
  },
  headline: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  subheadline: {
    fontSize: 15,
    lineHeight: 20,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
  },
  textAction: {
    fontSize: 15,
    fontWeight: '600',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
