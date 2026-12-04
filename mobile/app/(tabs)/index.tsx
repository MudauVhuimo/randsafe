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
import { SafeAreaView } from 'react-native-safe-area-context';

import { getCoachInsights, getSafeToSpend } from '@/src/api/client';
import type {
  CoachInsightResponse,
  SafeToSpendResponse,
} from '@/src/api/types';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { Colors } from '@/src/theme/colors';
import {
  formatCycleLabel,
  formatShortDate,
  formatZar,
  shiftCycleKey,
} from '@/src/utils/format';

export default function HomeScreen() {
  const router = useRouter();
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
        // Coach failure should not hide core financial dashboard
      } finally {
        setLoadingCoach(false);
      }
    },
    [apiConfig]
  );

  const loadDashboard = useCallback(
    async (cycleKey?: string, isPullRefresh = false) => {
      if (!isHydrated) return;
      if (isPullRefresh) {
        setRefreshing(true);
      } else {
        setLoadingDash(true);
      }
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
    setSelectedCycle(shiftCycleKey(dashboard.cycleKey, delta));
  }

  const hasTransactions =
    dashboard !== null &&
    (dashboard.cycleIncomeCents > 0 ||
      dashboard.totalSpentCents > 0 ||
      dashboard.currentBalanceCents !== 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDashboard(selectedCycle, true)}
            tintColor={Colors.emerald}
          />
        }>
        {/* Header & Cycle Switcher */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.wordmark}>Randsafe</Text>
            <Text style={styles.tagline}>Capitec Payday Discipline</Text>
          </View>
          <View style={styles.cyclePill}>
            <Pressable
              onPress={() => handleStepCycle(-1)}
              hitSlop={8}
              style={styles.cycleArrow}>
              <Text style={styles.cycleArrowText}>◀</Text>
            </Pressable>
            <Text style={styles.cycleLabel}>
              {dashboard
                ? formatCycleLabel(dashboard.cycleKey)
                : selectedCycle ?? 'Current'}
            </Text>
            <Pressable
              onPress={() => handleStepCycle(1)}
              hitSlop={8}
              style={styles.cycleArrow}>
              <Text style={styles.cycleArrowText}>▶</Text>
            </Pressable>
          </View>
        </View>

        {selectedCycle && (
          <Pressable
            onPress={() => setSelectedCycle(undefined)}
            style={styles.resetCycleChip}>
            <Text style={styles.resetCycleText}>
              Viewing {selectedCycle} • Tap for current payday cycle
            </Text>
          </Pressable>
        )}

        {/* Loading state */}
        {loadingDash && !dashboard && (
          <View style={styles.centerCard}>
            <ActivityIndicator color={Colors.emerald} size="large" />
            <Text style={styles.mutedText}>Loading payday cycle...</Text>
          </View>
        )}

        {/* Offline Error Banner */}
        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Server Unreachable</Text>
            <Text style={styles.errorBody}>{error}</Text>
            <View style={styles.inlineActions}>
              <Pressable
                onPress={() => loadDashboard(selectedCycle)}
                style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Retry</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/settings')}
                style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Server Settings</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Empty statement onboarding prompt */}
        {dashboard && !hasTransactions && (
          <View style={styles.onboardingCard}>
            <Text style={styles.onboardingTitle}>
              No Capitec statement imported for{' '}
              {formatCycleLabel(dashboard.cycleKey)}
            </Text>
            <Text style={styles.mutedText}>
              Export your CSV from the Capitec app or online banking and import
              it to unlock your Safe-to-Spend budget, Payday Cash Split, and
              AI Coach insights.
            </Text>
            <Pressable
              onPress={() => router.push('/import')}
              style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>
                Import Capitec CSV Now
              </Text>
            </Pressable>
          </View>
        )}

        {/* Main Safe-to-Spend Hero Card */}
        {dashboard && (
          <>
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <Text style={styles.heroEyebrow}>SAFE TO SPEND PER DAY</Text>
                <View style={styles.countdownBadge}>
                  <Text style={styles.countdownText}>
                    {dashboard.daysRemaining}d left • Payday{' '}
                    {formatShortDate(dashboard.nextPayday)}
                  </Text>
                </View>
              </View>

              <Text
                style={[
                  styles.heroAmount,
                  dashboard.remainingBudgetCents < 0 && styles.heroAmountDanger,
                ]}>
                {formatZar(dashboard.safeToSpendPerDayCents)}
                <Text style={styles.heroPerDay}> /day</Text>
              </Text>

              <Text style={styles.heroSub}>
                {dashboard.remainingBudgetCents >= 0
                  ? `${formatZar(dashboard.remainingBudgetCents)} remaining in spendable pool (${formatShortDate(dashboard.cycleStart)} – ${formatShortDate(dashboard.cycleEnd)})`
                  : `Over spendable pool by ${formatZar(Math.abs(dashboard.remainingBudgetCents))} — pause non-essential swipes`}
              </Text>

              {/* Cycle elapsed bar */}
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(
                        100,
                        Math.round(
                          (dashboard.daysElapsed /
                            Math.max(1, dashboard.totalDays)) *
                            100
                        )
                      )}%`,
                    },
                  ]}
                />
              </View>
              <Text style={styles.progressCaption}>
                Day {dashboard.daysElapsed} of {dashboard.totalDays} in cycle •
                Current Bank Balance:{' '}
                <Text style={styles.boldWhite}>
                  {formatZar(dashboard.currentBalanceCents)}
                </Text>
              </Text>

              {/* 4 Compact Stat Tiles */}
              <View style={styles.statsGrid}>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>Cycle Income</Text>
                  <Text style={[styles.statValue, { color: Colors.emeraldLight }]}>
                    {formatZar(dashboard.cycleIncomeCents, { wholeRands: true })}
                  </Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>Total Spent</Text>
                  <Text style={styles.statValue}>
                    {formatZar(dashboard.totalSpentCents, { wholeRands: true })}
                  </Text>
                  {dashboard.pendingSpentCents > 0 && (
                    <Text style={styles.statHint}>
                      incl. {formatZar(dashboard.pendingSpentCents, { wholeRands: true })} pending
                    </Text>
                  )}
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>
                    Auto-Save ({dashboard.surplusSavePercent}%)
                  </Text>
                  <Text style={[styles.statValue, { color: Colors.emerald }]}>
                    {formatZar(dashboard.autoSaveTargetCents, { wholeRands: true })}
                  </Text>
                  <Text style={styles.statHint}>
                    {dashboard.savingsIntensity} • Saved{' '}
                    {formatZar(dashboard.actualSavedCents, { wholeRands: true })}
                  </Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>Essential Baseline</Text>
                  <Text style={styles.statValue}>
                    {formatZar(dashboard.rollingEssentialBaselineCents, {
                      wholeRands: true,
                    })}
                  </Text>
                  <Text style={styles.statHint}>
                    Wants {formatZar(dashboard.wantsSpentCents, { wholeRands: true })}
                  </Text>
                </View>
              </View>
            </View>

            {/* Payday Cash-Withdraw Plan */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardTitle}>Payday Cash-Withdraw Plan</Text>
                <View style={styles.tagPill}>
                  <Text style={styles.tagPillText}>ANTI-IMPULSE</Text>
                </View>
              </View>
              <Text style={styles.mutedText}>
                {dashboard.paydayPlan.summary}
              </Text>

              {/* Stacked 3-way split bar */}
              <PaydaySplitBar
                lockCents={dashboard.paydayPlan.lockInSavingsCents}
                cardCents={dashboard.paydayPlan.keepOnCardCents}
                cashCents={dashboard.paydayPlan.withdrawAsCashCents}
              />

              <View style={styles.splitRows}>
                <SplitRow
                  color={Colors.emerald}
                  label="1. Lock in My Savings"
                  sub="Move straight out of transactional card on payday"
                  amount={formatZar(dashboard.paydayPlan.lockInSavingsCents, {
                    wholeRands: true,
                  })}
                />
                <SplitRow
                  color={Colors.amber}
                  label="2. Keep on Card"
                  sub={`Detected subscriptions (${formatZar(
                    dashboard.paydayPlan.recurringSubscriptionsCents,
                    { wholeRands: true }
                  )}) + R100 Insf. Funds buffer`}
                  amount={formatZar(dashboard.paydayPlan.keepOnCardCents, {
                    wholeRands: true,
                  })}
                />
                <SplitRow
                  color={Colors.cyan}
                  label="3. Withdraw as Cash"
                  sub="Physical cash envelope for day-to-day discipline"
                  amount={formatZar(dashboard.paydayPlan.withdrawAsCashCents, {
                    wholeRands: true,
                  })}
                />
              </View>
            </View>

            {/* Randsafe AI Financial Coach */}
            <View style={styles.coachCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.coachTitleGroup}>
                  <Text style={styles.cardTitle}>Randsafe Coach</Text>
                  {coach && (
                    <View style={styles.coachBadge}>
                      <Text style={styles.coachBadgeText}>
                        {coach.provider === 'GEMINI_FREE_TIER'
                          ? 'GEMINI FREE'
                          : 'LOCAL COACH'}
                        {coach.cached ? ' • CACHED' : ''}
                      </Text>
                    </View>
                  )}
                </View>
                <Pressable
                  onPress={() => loadCoach(dashboard.cycleKey, true)}
                  disabled={loadingCoach}
                  style={styles.smallRefreshBtn}>
                  {loadingCoach ? (
                    <ActivityIndicator size="small" color={Colors.violetLight} />
                  ) : (
                    <Text style={styles.smallRefreshText}>Refresh</Text>
                  )}
                </Pressable>
              </View>

              {!coach && loadingCoach && (
                <Text style={styles.mutedText}>
                  Analysing anonymised ZAR metrics...
                </Text>
              )}

              {coach && (
                <View style={styles.coachBody}>
                  <Text style={styles.coachVerdict}>{coach.verdict}</Text>

                  {coach.moneyLeaks.length > 0 && (
                    <View style={styles.coachSection}>
                      <Text style={styles.coachSectionLabel}>
                        TOP MONEY LEAKS
                      </Text>
                      {coach.moneyLeaks.map((leak, idx) => (
                        <Text key={idx} style={styles.coachBullet}>
                          • {leak}
                        </Text>
                      ))}
                    </View>
                  )}

                  {coach.actionSteps.length > 0 && (
                    <View style={styles.coachSection}>
                      <Text style={styles.coachSectionLabel}>
                        NEXT STEPS THIS CYCLE
                      </Text>
                      {coach.actionSteps.map((step, idx) => (
                        <Text key={idx} style={styles.coachBullet}>
                          {idx + 1}. {step}
                        </Text>
                      ))}
                    </View>
                  )}

                  {coach.paydayCashTip ? (
                    <View style={styles.cashTipBox}>
                      <Text style={styles.cashTipText}>
                        {coach.paydayCashTip}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>

            {/* Envelopes Preview */}
            {dashboard.envelopes.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardTitle}>Category Envelopes</Text>
                  <Pressable onPress={() => router.push('/settings')}>
                    <Text style={styles.linkText}>Manage</Text>
                  </Pressable>
                </View>
                <View style={styles.envelopeList}>
                  {dashboard.envelopes.map((env) => {
                    const statusColor =
                      env.status === 'EXCEEDED'
                        ? Colors.red
                        : env.status === 'WARNING'
                          ? Colors.amber
                          : Colors.emerald;
                    return (
                      <View key={env.envelopeId} style={styles.envelopeRow}>
                        <View style={styles.envelopeHeader}>
                          <Text style={styles.envelopeName}>
                            {env.category.name}
                          </Text>
                          <Text style={[styles.envelopeNums, { color: statusColor }]}>
                            {formatZar(env.spentCents, { wholeRands: true })} /{' '}
                            {formatZar(env.limitCents, { wholeRands: true })} (
                            {env.percentUsed}%)
                          </Text>
                        </View>
                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                backgroundColor: statusColor,
                                width: `${Math.min(100, env.percentUsed)}%`,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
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
  const total = lockCents + cardCents + cashCents;
  if (total <= 0) {
    return (
      <View style={styles.splitBarTrack}>
        <View style={[styles.splitBarSegment, { flex: 1, backgroundColor: Colors.borderStrong }]} />
      </View>
    );
  }
  return (
    <View style={styles.splitBarTrack}>
      {lockCents > 0 && (
        <View
          style={[
            styles.splitBarSegment,
            { flex: lockCents, backgroundColor: Colors.emerald },
          ]}
        />
      )}
      {cardCents > 0 && (
        <View
          style={[
            styles.splitBarSegment,
            { flex: cardCents, backgroundColor: Colors.amber },
          ]}
        />
      )}
      {cashCents > 0 && (
        <View
          style={[
            styles.splitBarSegment,
            { flex: cashCents, backgroundColor: Colors.cyan },
          ]}
        />
      )}
    </View>
  );
}

function SplitRow({
  color,
  label,
  sub,
  amount,
}: {
  color: string;
  label: string;
  sub: string;
  amount: string;
}) {
  return (
    <View style={styles.splitRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View style={styles.splitTextCol}>
        <Text style={styles.splitLabel}>{label}</Text>
        <Text style={styles.splitSub}>{sub}</Text>
      </View>
      <Text style={styles.splitAmount}>{amount}</Text>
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
  },
  wordmark: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  tagline: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  cyclePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 10,
  },
  cycleArrow: {
    paddingHorizontal: 4,
  },
  cycleArrowText: {
    color: Colors.emeraldLight,
    fontSize: 12,
    fontWeight: '700',
  },
  cycleLabel: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  resetCycleChip: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emeraldBorder,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  resetCycleText: {
    color: Colors.emeraldLight,
    fontSize: 12,
    fontWeight: '600',
  },
  centerCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  errorCard: {
    backgroundColor: Colors.redBg,
    borderColor: Colors.red,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  errorTitle: {
    color: Colors.redLight,
    fontSize: 15,
    fontWeight: '700',
  },
  errorBody: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  onboardingCard: {
    backgroundColor: Colors.card,
    borderColor: Colors.emeraldBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  onboardingTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  heroCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.emeraldBorder,
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroEyebrow: {
    color: Colors.emeraldLight,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  countdownBadge: {
    backgroundColor: Colors.cardElevated,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  countdownText: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  heroAmount: {
    color: Colors.emeraldLight,
    fontSize: 40,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  heroAmountDanger: {
    color: Colors.redLight,
  },
  heroPerDay: {
    color: Colors.textMuted,
    fontSize: 18,
    fontWeight: '600',
  },
  heroSub: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: Colors.cardElevated,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: Colors.emerald,
  },
  progressCaption: {
    color: Colors.textMuted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  boldWhite: {
    color: Colors.text,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  statTile: {
    width: '48.5%',
    backgroundColor: Colors.cardElevated,
    borderRadius: 14,
    padding: 12,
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
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statHint: {
    color: Colors.textSubtle,
    fontSize: 11,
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
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  tagPill: {
    backgroundColor: Colors.cyanBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  tagPillText: {
    color: Colors.cyanLight,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  splitBarTrack: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 999,
    overflow: 'hidden',
    gap: 2,
    marginVertical: 2,
  },
  splitBarSegment: {
    height: '100%',
  },
  splitRows: {
    gap: 10,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  splitTextCol: {
    flex: 1,
    gap: 1,
  },
  splitLabel: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  splitSub: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  splitAmount: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  coachCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.violet,
    gap: 10,
  },
  coachTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  coachBadge: {
    backgroundColor: Colors.violetBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  coachBadgeText: {
    color: Colors.violetLight,
    fontSize: 10,
    fontWeight: '700',
  },
  smallRefreshBtn: {
    backgroundColor: Colors.chipBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  smallRefreshText: {
    color: Colors.violetLight,
    fontSize: 12,
    fontWeight: '700',
  },
  coachBody: {
    gap: 10,
  },
  coachVerdict: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  coachSection: {
    gap: 4,
  },
  coachSectionLabel: {
    color: Colors.violetLight,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  coachBullet: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  cashTipBox: {
    backgroundColor: Colors.cardElevated,
    borderRadius: 12,
    padding: 10,
    borderLeftWidth: 3,
    borderLeftColor: Colors.emerald,
  },
  cashTipText: {
    color: Colors.emeraldLight,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  envelopeList: {
    gap: 10,
  },
  envelopeRow: {
    gap: 5,
  },
  envelopeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  envelopeName: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  envelopeNums: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  linkText: {
    color: Colors.emeraldLight,
    fontSize: 13,
    fontWeight: '700',
  },
  mutedText: {
    color: Colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  inlineActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: Colors.emeraldBg,
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: Colors.chipBg,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
});
