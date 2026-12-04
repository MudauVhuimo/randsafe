import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getAnalyticsSummary,
  getCoachInsights,
  getSafeToSpend,
  listCategories,
  recategoriseTransaction,
} from '@/src/api/client';
import type {
  AnalyticsSummaryResponse,
  CategoryDto,
  CoachInsightResponse,
  DepositItem,
  SafeToSpendResponse,
} from '@/src/api/types';
import {
  AnimatedProgressBar,
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  hapticSuccess,
  IconBadge,
  LiquidGlassSurface,
  PrimaryButton,
  RandsafeLogo,
  SectionFooter,
  SectionHeader,
  SheetHeader,
} from '@/src/components/AppleUI';
import { AppearanceSheet } from '@/src/components/AppearanceSheet';
import {
  type DrilldownQuery,
  TransactionsDrilldownSheet,
} from '@/src/components/TransactionsDrilldownSheet';
import {
  type HeroStyle,
  useAppConfig,
} from '@/src/context/AppConfigContext';
import { type AppTheme, useTheme } from '@/src/theme/useTheme';
import {
  formatCycleLabel,
  formatDateTime,
  formatShortDate,
  formatZar,
  shiftCycleKey,
} from '@/src/utils/format';

export default function TodayScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { apiConfig, heroStyle, isHydrated, dataVersion, bumpDataVersion } =
    useAppConfig();

  const [selectedCycle, setSelectedCycle] = useState<string | undefined>(
    undefined
  );
  const [dashboard, setDashboard] = useState<SafeToSpendResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(
    null
  );
  const [coach, setCoach] = useState<CoachInsightResponse | null>(null);
  const [categories, setCategories] = useState<CategoryDto[]>([]);

  const [loadingDash, setLoadingDash] = useState(true);
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive Drill-Down & Appearance Sheets
  const [incomeSheetOpen, setIncomeSheetOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [togglingDepositId, setTogglingDepositId] = useState<string | null>(
    null
  );
  const [drilldown, setDrilldown] = useState<DrilldownQuery | null>(null);

  const loadCoach = useCallback(
    async (cycleKey?: string, forceRefresh = false) => {
      setLoadingCoach(true);
      try {
        const res = await getCoachInsights(apiConfig, cycleKey, forceRefresh);
        setCoach(res);
      } catch {
        // Keep primary balance & budget visible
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
        const [dash, summary, cats] = await Promise.all([
          getSafeToSpend(apiConfig, cycleKey),
          getAnalyticsSummary(apiConfig, cycleKey, 12).catch(() => null),
          listCategories(apiConfig).catch(() => [] as CategoryDto[]),
        ]);
        setDashboard(dash);
        if (summary) setAnalytics(summary);
        if (cats.length > 0) setCategories(cats);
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

  async function handleToggleDeposit(
    deposit: DepositItem,
    includeAsIncome: boolean
  ) {
    const incomeCat = categories.find((c) => c.slug === 'income-allowance');
    const passThroughCat = categories.find((c) => c.slug === 'reimbursements');
    const target = includeAsIncome ? incomeCat : passThroughCat;
    if (!target) return;

    setTogglingDepositId(deposit.id);
    try {
      await recategoriseTransaction(apiConfig, deposit.id, {
        categoryId: target.id,
        createRule: false,
        rulePattern: null,
      });
      hapticSuccess();
      bumpDataVersion();
    } finally {
      setTogglingDepositId(null);
    }
  }

  const hasTransactions =
    dashboard !== null &&
    (dashboard.cycleIncomeCents > 0 ||
      dashboard.excludedDepositsCents > 0 ||
      dashboard.totalSpentCents > 0 ||
      dashboard.currentBalanceCents !== 0);

  const spendablePoolCents = dashboard
    ? Math.max(1, dashboard.cycleIncomeCents - dashboard.autoSaveTargetCents)
    : 1;
  const spendProgressPct = dashboard
    ? Math.min(
        100,
        Math.round((dashboard.totalSpentCents / spendablePoolCents) * 100)
      )
    : 0;
  const timeProgressPct = dashboard
    ? Math.min(
        100,
        Math.max(
          2,
          Math.round(
            (dashboard.daysElapsed / Math.max(1, dashboard.totalDays)) * 100
          )
        )
      )
    : 0;

  const overBudget = dashboard ? dashboard.remainingBudgetCents < 0 : false;
  const aheadOfPace = !overBudget && spendProgressPct > timeProgressPct + 12;

  const intensityLabel = dashboard
    ? `${dashboard.savingsIntensity.charAt(0)}${dashboard.savingsIntensity
        .slice(1)
        .toLowerCase()} · ${dashboard.surplusSavePercent}%`
    : '';

  const totalAvgSpend = analytics
    ? analytics.avgMonthlyEssentialCents + analytics.avgMonthlyDiscretionaryCents
    : 0;

  const allowanceDeposits = dashboard
    ? dashboard.cycleDeposits.filter((d) => d.countedAsIncome)
    : [];
  const otherMoneyInDeposits = dashboard
    ? dashboard.cycleDeposits.filter((d) => !d.countedAsIncome)
    : [];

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
        {/* Branded Header with Custom Vault Arc SVG Logo + White Liquid Glass Controls */}
        <View style={styles.headerRow}>
          <View style={styles.brandGroup}>
            <RandsafeLogo size={32} />
            <Text style={[styles.largeTitle, { color: theme.label }]}>
              Randsafe
            </Text>
          </View>

          <View style={styles.headerActions}>
            <LiquidGlassSurface style={styles.glassIconWrap}>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setAppearanceOpen(true);
                }}
                accessibilityLabel="Change palette and balance style"
                style={({ pressed }) => [
                  styles.iconOnlyPill,
                  { opacity: pressed ? 0.7 : 1 },
                ]}>
                <SymbolView
                  name={{
                    ios: 'paintpalette',
                    android: 'palette',
                    web: 'palette',
                  }}
                  tintColor={theme.tint}
                  size={16}
                />
              </Pressable>
            </LiquidGlassSurface>

            <LiquidGlassSurface style={styles.importPillGlass}>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  router.push('/import');
                }}
                style={({ pressed }) => [
                  styles.importPill,
                  { opacity: pressed ? 0.72 : 1 },
                ]}>
                <SymbolView
                  name={{ ios: 'arrow.up.doc', android: 'upload', web: 'upload' }}
                  tintColor={theme.tint}
                  size={14}
                />
                <Text style={[styles.importPillText, { color: theme.tint }]}>
                  Import CSV
                </Text>
              </Pressable>
            </LiquidGlassSurface>
          </View>
        </View>

        {/* Month-by-Month Cycle Bar (White-Filled Liquid Glass pill on iOS 26) */}
        <View style={styles.cycleRow}>
          <LiquidGlassSurface style={styles.cycleControl}>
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
                size={13}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                if (selectedCycle) {
                  hapticSelection();
                  setSelectedCycle(undefined);
                }
              }}>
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
                size={13}
              />
            </Pressable>
          </LiquidGlassSurface>

          {dashboard && (
            <Text
              style={[
                styles.footnote,
                styles.tabular,
                { color: theme.secondaryLabel },
              ]}>
              {dashboard.daysRemaining}d to{' '}
              {formatShortDate(dashboard.nextPayday)}
            </Text>
          )}
        </View>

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
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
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
            <RandsafeLogo size={52} />
            <Text style={[styles.emptyTitle, { color: theme.label }]}>
              No statement for {formatCycleLabel(dashboard.cycleKey)}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.secondaryLabel }]}>
              Import a Capitec CSV file to calculate your available balance,
              daily safe spend, and monthly averages automatically.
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
            {/* LIVE-SWITCHABLE HERO BALANCE SECTION (Apple Card · Deep Blue Card · Borderless) */}
            <HeroBalanceSection
              heroStyle={heroStyle}
              theme={theme}
              dashboard={dashboard}
              overBudget={overBudget}
              aheadOfPace={aheadOfPace}
              spendProgressPct={spendProgressPct}
              timeProgressPct={timeProgressPct}
              intensityLabel={intensityLabel}
              onPressIncome={() => {
                hapticSelection();
                setIncomeSheetOpen(true);
              }}
              onPressSpent={() => {
                hapticSelection();
                setDrilldown({
                  title: `Spent · ${formatCycleLabel(dashboard.cycleKey)}`,
                  subtitle: `${formatShortDate(dashboard.cycleStart)} – ${formatShortDate(dashboard.cycleEnd)}`,
                  params: {
                    from: dashboard.cycleStart,
                    to: dashboard.cycleEnd,
                    entryType: 'EXPENSE',
                    sort: 'amount_asc',
                  },
                });
              }}
              onPressSaveTarget={() => {
                hapticSelection();
                router.push('/settings');
              }}
            />

            {/* Payday Split — Interactive Rows */}
            <SectionHeader title="Payday plan" />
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
                subtitle={`Saved ${formatZar(dashboard.actualSavedCents, { wholeRands: true })} this cycle`}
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
                subtitle={`${formatZar(dashboard.paydayPlan.recurringSubscriptionsCents, { wholeRands: true })} active subscriptions + R100 buffer`}
                amount={formatZar(dashboard.paydayPlan.keepOnCardCents, {
                  wholeRands: true,
                })}
                onPress={() => {
                  hapticSelection();
                  setDrilldown({
                    title: 'Digital subscriptions',
                    subtitle: 'Active digital subscriptions billed in the last 45 days',
                    params: { recurringOnly: true, sort: 'date_desc' },
                  });
                }}
              />
              <HairlineSeparator insetLeft={60} />
              <SplitRow
                icon={{
                  ios: 'banknote.fill',
                  android: 'payments',
                  web: 'payments',
                }}
                iconColor={theme.cashTint}
                iconBg={theme.cashSoft}
                title="Withdraw as cash"
                subtitle="Physical cash for daily spend"
                amount={formatZar(dashboard.paydayPlan.withdrawAsCashCents, {
                  wholeRands: true,
                })}
              />
            </GroupedCard>

            {/* Payday-Relative Active Digital Subscription Schedule */}
            {dashboard.upcomingSubscriptions.length > 0 && (
              <>
                <SectionHeader
                  title="Subscriptions"
                  trailing={
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        {
                          color:
                            dashboard.remainingSubscriptionsDueCents > 0
                              ? theme.warning
                              : theme.positive,
                          fontWeight: '600',
                        },
                      ]}>
                      {dashboard.remainingSubscriptionsDueCents > 0
                        ? `${formatZar(dashboard.remainingSubscriptionsDueCents, { wholeRands: true })} still due`
                        : 'All paid this cycle'}
                    </Text>
                  }
                />
                <GroupedCard>
                  {dashboard.upcomingSubscriptions.map((sub, idx) => {
                    const dueLabel = sub.paidThisCycle
                      ? 'Paid'
                      : sub.daysUntilDue === 0
                        ? 'Due today'
                        : sub.daysUntilDue > 0
                          ? `In ${sub.daysUntilDue}d`
                          : `${Math.abs(sub.daysUntilDue)}d overdue`;
                    const statusColor = sub.paidThisCycle
                      ? theme.positive
                      : sub.daysUntilDue <= 3
                        ? theme.destructive
                        : theme.warning;
                    const paydayOffset =
                      sub.daysAfterPayday === 0
                        ? 'Payday'
                        : `Payday +${sub.daysAfterPayday}d`;

                    return (
                      <React.Fragment key={`${sub.merchant}-${idx}`}>
                        {idx > 0 && <HairlineSeparator insetLeft={60} />}
                        <Pressable
                          onPress={() => {
                            hapticSelection();
                            setDrilldown({
                              title: sub.merchant,
                              subtitle: `Usually debits around day ${sub.typicalDayOfMonth} (${paydayOffset})`,
                              params: {
                                search: sub.searchKeyword || sub.merchant,
                                entryType: 'EXPENSE',
                                sort: 'date_desc',
                              },
                            });
                          }}
                          style={({ pressed }) => [
                            styles.splitRow,
                            pressed && {
                              backgroundColor: theme.surfaceTertiary,
                            },
                          ]}>
                          <View
                            style={[
                              styles.subDayBadge,
                              {
                                backgroundColor: sub.paidThisCycle
                                  ? theme.positiveSoft
                                  : theme.tintSoft,
                              },
                            ]}>
                            {sub.paidThisCycle ? (
                              <SymbolView
                                name={{
                                  ios: 'checkmark',
                                  android: 'check',
                                  web: 'check',
                                }}
                                tintColor={theme.positive}
                                size={14}
                              />
                            ) : (
                              <Text
                                style={[
                                  styles.subDayNum,
                                  styles.tabular,
                                  { color: theme.tint },
                                ]}>
                                +{sub.daysAfterPayday}d
                              </Text>
                            )}
                          </View>
                          <View style={styles.flexOne}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}
                              numberOfLines={1}>
                              {sub.merchant}
                            </Text>
                            <Text
                              style={[
                                styles.footnote,
                                styles.tabular,
                                { color: theme.secondaryLabel },
                              ]}>
                              {formatShortDate(sub.dueDateInCycle)} ·{' '}
                              {paydayOffset} ·{' '}
                              <Text
                                style={{
                                  color: statusColor,
                                  fontWeight: '600',
                                }}>
                                {dueLabel}
                              </Text>
                            </Text>
                          </View>
                          <View style={styles.tappableLabelRow}>
                            <Text
                              style={[
                                styles.rowAmount,
                                styles.tabular,
                                { color: theme.label },
                              ]}>
                              {formatZar(sub.expectedAmountCents, {
                                wholeRands: true,
                              })}
                            </Text>
                            <SymbolView
                              name={{
                                ios: 'chevron.right',
                                android: 'chevron_right',
                                web: 'chevron_right',
                              }}
                              tintColor={theme.tertiaryLabel}
                              size={11}
                            />
                          </View>
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </GroupedCard>
                {dashboard.remainingSubscriptionsDueCents > 0 && (
                  <SectionFooter
                    text={`Keep at least ${formatZar(dashboard.remainingSubscriptionsDueCents + 10_000, { wholeRands: true })} on your card (upcoming subscriptions + R100 buffer) so debit orders don't fail.`}
                  />
                )}
              </>
            )}

            {/* Fixed vs Flexible Monthly Average Preview */}
            {analytics && totalAvgSpend > 0 && (
              <>
                <SectionHeader
                  title="Fixed vs flexible"
                  trailing={
                    <Pressable
                      onPress={() => {
                        hapticSelection();
                        router.push('/insights');
                      }}
                      hitSlop={10}>
                      <Text style={[styles.textAction, { color: theme.tint }]}>
                        Averages
                      </Text>
                    </Pressable>
                  }
                />
                <GroupedCard>
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      router.push('/insights');
                    }}
                    style={({ pressed }) => [
                      styles.fixedPreviewBody,
                      pressed && { opacity: 0.78 },
                    ]}>
                    <View style={styles.splitBarTrack}>
                      <View
                        style={[
                          styles.splitSeg,
                          {
                            flex: Math.max(
                              1,
                              analytics.avgMonthlyEssentialCents
                            ),
                            backgroundColor: theme.tint,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.splitSeg,
                          {
                            flex: Math.max(
                              1,
                              analytics.avgMonthlyDiscretionaryCents
                            ),
                            backgroundColor: theme.destructive,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.rowBetween}>
                      <View>
                        <Text
                          style={[
                            styles.caption,
                            { color: theme.secondaryLabel },
                          ]}>
                          Fixed essentials avg
                        </Text>
                        <Text
                          style={[
                            styles.metricVal,
                            styles.tabular,
                            { color: theme.tint },
                          ]}>
                          {formatZar(analytics.avgMonthlyEssentialCents, {
                            wholeRands: true,
                          })}
                          /mo
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={[
                            styles.caption,
                            { color: theme.secondaryLabel },
                          ]}>
                          Flexible (you) avg
                        </Text>
                        <Text
                          style={[
                            styles.metricVal,
                            styles.tabular,
                            { color: theme.destructive },
                          ]}>
                          {formatZar(analytics.avgMonthlyDiscretionaryCents, {
                            wholeRands: true,
                          })}
                          /mo
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                </GroupedCard>
              </>
            )}

            {/* Coach Brief */}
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

            {/* Clickable Spending Caps */}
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
                        <Pressable
                          onPress={() => {
                            hapticSelection();
                            setDrilldown({
                              title: env.category.name,
                              subtitle: `${formatCycleLabel(dashboard.cycleKey)} cap: ${formatZar(env.limitCents, { wholeRands: true })}`,
                              params: {
                                from: dashboard.cycleStart,
                                to: dashboard.cycleEnd,
                                categoryId: env.category.id,
                                sort: 'date_desc',
                              },
                            });
                          }}
                          style={({ pressed }) => [
                            styles.envelopeRow,
                            pressed && { backgroundColor: theme.surfaceTertiary },
                          ]}>
                          <View style={styles.rowBetween}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}>
                              {env.category.name}
                            </Text>
                            <View style={styles.tappableLabelRow}>
                              <Text
                                style={[
                                  styles.footnote,
                                  styles.tabular,
                                  { color: barColor, fontWeight: '600' },
                                ]}>
                                {formatZar(env.spentCents, {
                                  wholeRands: true,
                                })}{' '}
                                of{' '}
                                {formatZar(env.limitCents, {
                                  wholeRands: true,
                                })}
                              </Text>
                              <SymbolView
                                name={{
                                  ios: 'chevron.right',
                                  android: 'chevron_right',
                                  web: 'chevron_right',
                                }}
                                tintColor={theme.tertiaryLabel}
                                size={11}
                              />
                            </View>
                          </View>
                          <AnimatedProgressBar
                            percent={env.percentUsed}
                            color={barColor}
                            trackColor={theme.surfaceSecondary}
                            height={5}
                          />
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

      {/* Live Palette & Hero Balance Style Switcher */}
      <AppearanceSheet
        visible={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
      />

      {/* Universal Clickable Drilldown Sheet */}
      <TransactionsDrilldownSheet
        query={drilldown}
        onClose={() => setDrilldown(null)}
      />

      {/* Clean Cycle Income Inspector PageSheet */}
      <Modal
        visible={incomeSheetOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setIncomeSheetOpen(false)}>
        <SafeAreaView
          style={[styles.safe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="Cycle Income"
            onCancel={() => setIncomeSheetOpen(false)}
            onDone={() => setIncomeSheetOpen(false)}
            doneLabel="Done"
          />
          {dashboard && (
            <ScrollView contentContainerStyle={styles.sheetScroll}>
              <GroupedCard style={styles.sheetHero}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Budget allowance ({formatCycleLabel(dashboard.cycleKey)})
                </Text>
                <Text
                  style={[
                    styles.sheetHeroAmount,
                    styles.tabular,
                    { color: theme.label },
                  ]}>
                  {formatZar(dashboard.cycleIncomeCents)}
                </Text>
                {dashboard.excludedDepositsCents > 0 && (
                  <Text
                    style={[
                      styles.footnote,
                      styles.tabular,
                      { color: theme.secondaryLabel },
                    ]}>
                    {formatZar(dashboard.excludedDepositsCents)} kept separate
                    in Other Money In
                  </Text>
                )}
              </GroupedCard>

              <SectionFooter text="Randsafe detects your recurring monthly allowance automatically. Friend repayments and extra transfers stay separate unless you turn one on." />

              {/* Section 1: Allowance */}
              <SectionHeader title="Allowance (counted in budget)" compact />
              <GroupedCard>
                {allowanceDeposits.length === 0 ? (
                  <View style={styles.emptyHistory}>
                    <Text
                      style={[
                        styles.subheadline,
                        { color: theme.secondaryLabel },
                      ]}>
                      No allowance deposit detected for this cycle. Turn on any
                      deposit below to include it.
                    </Text>
                  </View>
                ) : (
                  allowanceDeposits.map((dep, idx) => (
                    <DepositToggleRow
                      key={dep.id}
                      deposit={dep}
                      index={idx}
                      busy={togglingDepositId === dep.id}
                      onToggle={(nextVal) => handleToggleDeposit(dep, nextVal)}
                    />
                  ))
                )}
              </GroupedCard>

              {/* Section 2: Other Money In */}
              {otherMoneyInDeposits.length > 0 && (
                <>
                  <SectionHeader title="Other money in (excluded)" compact />
                  <GroupedCard>
                    {otherMoneyInDeposits.map((dep, idx) => (
                      <DepositToggleRow
                        key={dep.id}
                        deposit={dep}
                        index={idx}
                        busy={togglingDepositId === dep.id}
                        onToggle={(nextVal) =>
                          handleToggleDeposit(dep, nextVal)
                        }
                      />
                    ))}
                  </GroupedCard>
                </>
              )}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function HeroBalanceSection({
  heroStyle,
  theme,
  dashboard,
  overBudget,
  aheadOfPace,
  spendProgressPct,
  timeProgressPct,
  intensityLabel,
  onPressIncome,
  onPressSpent,
  onPressSaveTarget,
}: {
  heroStyle: HeroStyle;
  theme: AppTheme;
  dashboard: SafeToSpendResponse;
  overBudget: boolean;
  aheadOfPace: boolean;
  spendProgressPct: number;
  timeProgressPct: number;
  intensityLabel: string;
  onPressIncome: () => void;
  onPressSpent: () => void;
  onPressSaveTarget: () => void;
}) {
  const isDeepBlue = heroStyle === 'deepBlue';
  const isBorderless = heroStyle === 'borderless';

  const paceLabel = overBudget
    ? 'Over budget'
    : aheadOfPace
      ? 'Ahead of pace'
      : 'On pace';

  const paceColor = isDeepBlue
    ? overBudget
      ? '#FF8A80'
      : aheadOfPace
        ? '#FFD07B'
        : '#78E8A5'
    : overBudget
      ? theme.destructive
      : aheadOfPace
        ? theme.warning
        : theme.positive;

  const paceBg = isDeepBlue
    ? theme.heroSurface
    : overBudget
      ? theme.destructiveSoft
      : aheadOfPace
        ? theme.warningSoft
        : theme.positiveSoft;

  const subline = overBudget
    ? `Over spendable pool by ${formatZar(Math.abs(dashboard.remainingBudgetCents))}`
    : `${formatZar(dashboard.remainingBudgetCents)} remaining until ${formatShortDate(dashboard.nextPayday)}`;

  // 3. BORDERLESS CANVAS STYLE (Apple Cash inspired)
  if (isBorderless) {
    return (
      <Animated.View
        entering={FadeInDown.duration(300)}
        style={styles.borderlessWrap}>
        <View style={styles.borderlessTop}>
          <View>
            <Text style={[styles.heroLabelSmall, { color: theme.secondaryLabel }]}>
              Available balance
            </Text>
            <Text
              style={[
                styles.borderlessBalance,
                styles.tabular,
                { color: theme.label },
              ]}>
              {formatZar(dashboard.currentBalanceCents)}
            </Text>
          </View>
          <LiquidGlassSurface style={styles.borderlessPaceGlass}>
            <View style={styles.paceChipInner}>
              <View style={[styles.paceDot, { backgroundColor: paceColor }]} />
              <Text style={[styles.paceText, { color: paceColor }]}>
                {paceLabel}
              </Text>
            </View>
          </LiquidGlassSurface>
        </View>

        <View style={styles.borderlessSafeRow}>
          <LiquidGlassSurface style={styles.borderlessSafeGlass}>
            <View style={styles.borderlessSafePill}>
              <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
                Safe today
              </Text>
              <Text
                style={[
                  styles.borderlessSafeAmount,
                  styles.tabular,
                  { color: overBudget ? theme.destructive : theme.tint },
                ]}>
                {formatZar(dashboard.safeToSpendPerDayCents)}/day
              </Text>
            </View>
          </LiquidGlassSurface>
          <Text
            style={[
              styles.footnote,
              styles.tabular,
              styles.flexOne,
              { color: theme.secondaryLabel },
            ]}>
            {subline}
          </Text>
        </View>

        <View style={styles.meterWrap}>
          <AnimatedProgressBar
            percent={spendProgressPct}
            color={overBudget ? theme.destructive : theme.tint}
            trackColor={theme.surfaceSecondary}
            height={6}
            markerPercent={timeProgressPct}
            markerColor={theme.label}
          />
          <View style={styles.rowBetween}>
            <Text
              style={[
                styles.caption,
                styles.tabular,
                { color: theme.secondaryLabel },
              ]}>
              {spendProgressPct}% spent · Day {dashboard.daysElapsed}/
              {dashboard.totalDays}
            </Text>
            <Text
              style={[
                styles.caption,
                styles.tabular,
                { color: theme.tint, fontWeight: '600' },
              ]}>
              {intensityLabel}
            </Text>
          </View>
        </View>

        <GroupedCard>
          <HeroFooterStrip
            isDarkCard={false}
            theme={theme}
            dashboard={dashboard}
            onPressIncome={onPressIncome}
            onPressSpent={onPressSpent}
            onPressSaveTarget={onPressSaveTarget}
          />
        </GroupedCard>
      </Animated.View>
    );
  }

  // 1. PURE APPLE SURFACE CARD  OR  2. DEEP BLUE CARD
  const primaryText = isDeepBlue ? theme.heroText : theme.label;
  const secondaryText = isDeepBlue ? theme.heroSecondary : theme.secondaryLabel;
  const accentText = isDeepBlue ? theme.heroAccent : theme.tint;
  const barColor = isDeepBlue
    ? overBudget
      ? '#FF8A80'
      : '#FFFFFF'
    : overBudget
      ? theme.destructive
      : theme.tint;
  const trackColor = isDeepBlue ? theme.heroTrack : theme.surfaceSecondary;
  const markerColor = isDeepBlue ? theme.heroAccent : theme.label;

  return (
    <Animated.View
      entering={FadeInDown.duration(320)}
      style={[
        styles.heroCard,
        {
          backgroundColor: isDeepBlue ? theme.heroBg : theme.surface,
          borderColor: isDeepBlue ? theme.heroBorder : 'transparent',
          borderWidth: isDeepBlue ? 1 : 0,
        },
        theme.cardShadow,
      ]}>
      <View style={styles.heroTopRow}>
        <View>
          <Text style={[styles.heroLabelSmall, { color: secondaryText }]}>
            Available balance
          </Text>
          <Text
            style={[
              styles.heroBalance,
              styles.tabular,
              { color: primaryText },
            ]}>
            {formatZar(dashboard.currentBalanceCents)}
          </Text>
        </View>

        <View style={[styles.paceChip, { backgroundColor: paceBg }]}>
          <View style={[styles.paceDot, { backgroundColor: paceColor }]} />
          <Text style={[styles.paceText, { color: paceColor }]}>
            {paceLabel}
          </Text>
        </View>
      </View>

      <View style={styles.heroMain}>
        <Text style={[styles.heroLabelSmall, { color: secondaryText }]}>
          Safe to spend today
        </Text>
        <View style={styles.heroFigureRow}>
          <Text
            style={[
              styles.heroFigure,
              styles.tabular,
              {
                color: overBudget
                  ? isDeepBlue
                    ? '#FF8A80'
                    : theme.destructive
                  : primaryText,
              },
            ]}>
            {formatZar(dashboard.safeToSpendPerDayCents)}
          </Text>
          <Text style={[styles.heroUnit, { color: secondaryText }]}>/day</Text>
        </View>
        <Text
          style={[
            styles.heroSubline,
            styles.tabular,
            { color: secondaryText },
          ]}>
          {subline}
        </Text>

        <View style={styles.meterWrap}>
          <AnimatedProgressBar
            percent={spendProgressPct}
            color={barColor}
            trackColor={trackColor}
            height={6}
            markerPercent={timeProgressPct}
            markerColor={markerColor}
          />
          <View style={styles.rowBetween}>
            <Text
              style={[
                styles.caption,
                styles.tabular,
                { color: secondaryText },
              ]}>
              {spendProgressPct}% spent · Day {dashboard.daysElapsed}/
              {dashboard.totalDays}
            </Text>
            <Text
              style={[
                styles.caption,
                styles.tabular,
                { color: accentText, fontWeight: '600' },
              ]}>
              {intensityLabel}
            </Text>
          </View>
        </View>
      </View>

      <HeroFooterStrip
        isDarkCard={isDeepBlue}
        theme={theme}
        dashboard={dashboard}
        onPressIncome={onPressIncome}
        onPressSpent={onPressSpent}
        onPressSaveTarget={onPressSaveTarget}
      />
    </Animated.View>
  );
}

function HeroFooterStrip({
  isDarkCard,
  theme,
  dashboard,
  onPressIncome,
  onPressSpent,
  onPressSaveTarget,
}: {
  isDarkCard: boolean;
  theme: AppTheme;
  dashboard: SafeToSpendResponse;
  onPressIncome: () => void;
  onPressSpent: () => void;
  onPressSaveTarget: () => void;
}) {
  const bg = isDarkCard ? theme.heroSurface : theme.surface;
  const borderColor = isDarkCard ? theme.heroBorder : theme.separator;
  const labelColor = isDarkCard ? theme.heroSecondary : theme.secondaryLabel;
  const valueColor = isDarkCard ? theme.heroText : theme.label;
  const accentColor = isDarkCard ? theme.heroAccent : theme.tint;

  return (
    <View
      style={[
        styles.heroFooter,
        {
          backgroundColor: bg,
          borderTopColor: borderColor,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
      ]}>
      <Pressable
        onPress={onPressIncome}
        style={({ pressed }) => [
          styles.footerCol,
          pressed && { opacity: 0.65 },
        ]}>
        <View style={styles.tappableLabelRow}>
          <Text style={[styles.caption, { color: labelColor }]}>Allowance</Text>
          <SymbolView
            name={{
              ios: 'chevron.right',
              android: 'chevron_right',
              web: 'chevron_right',
            }}
            tintColor={accentColor}
            size={10}
          />
        </View>
        <Text
          style={[styles.footerMetric, styles.tabular, { color: valueColor }]}>
          {formatZar(dashboard.cycleIncomeCents, { wholeRands: true })}
        </Text>
        {dashboard.excludedDepositsCents > 0 ? (
          <Text style={[styles.microHint, { color: accentColor }]}>
            +{formatZar(dashboard.excludedDepositsCents, { wholeRands: true })}{' '}
            other
          </Text>
        ) : null}
      </Pressable>

      <View style={[styles.verticalDivider, { backgroundColor: borderColor }]} />

      <Pressable
        onPress={onPressSpent}
        style={({ pressed }) => [
          styles.footerCol,
          pressed && { opacity: 0.65 },
        ]}>
        <View style={styles.tappableLabelRow}>
          <Text style={[styles.caption, { color: labelColor }]}>Spent</Text>
          <SymbolView
            name={{
              ios: 'chevron.right',
              android: 'chevron_right',
              web: 'chevron_right',
            }}
            tintColor={labelColor}
            size={10}
          />
        </View>
        <Text
          style={[styles.footerMetric, styles.tabular, { color: valueColor }]}>
          {formatZar(dashboard.totalSpentCents, { wholeRands: true })}
        </Text>
      </Pressable>

      <View style={[styles.verticalDivider, { backgroundColor: borderColor }]} />

      <Pressable
        onPress={onPressSaveTarget}
        style={({ pressed }) => [
          styles.footerCol,
          pressed && { opacity: 0.65 },
        ]}>
        <Text style={[styles.caption, { color: labelColor }]}>Save target</Text>
        <Text
          style={[styles.footerMetric, styles.tabular, { color: accentColor }]}>
          {formatZar(dashboard.autoSaveTargetCents, { wholeRands: true })}
        </Text>
      </Pressable>
    </View>
  );
}

function DepositToggleRow({
  deposit,
  index,
  busy,
  onToggle,
}: {
  deposit: DepositItem;
  index: number;
  busy: boolean;
  onToggle: (nextVal: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <>
      {index > 0 && <HairlineSeparator insetLeft={16} />}
      <View style={styles.depositRow}>
        <View style={styles.flexOne}>
          <Text
            style={[styles.rowTitle, { color: theme.label }]}
            numberOfLines={1}>
            {deposit.description}
          </Text>
          <Text
            style={[
              styles.footnote,
              styles.tabular,
              { color: theme.secondaryLabel },
            ]}>
            {formatZar(deposit.amountCents, { showPlus: true })} ·{' '}
            {formatDateTime(deposit.transactionAt)}
          </Text>
        </View>
        {busy ? (
          <ActivityIndicator size="small" color={theme.tint} />
        ) : (
          <Switch
            value={deposit.countedAsIncome}
            onValueChange={onToggle}
            trackColor={{
              false: theme.surfaceSecondary,
              true: theme.tint,
            }}
          />
        )}
      </View>
    </>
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
            { flex: cardCents, backgroundColor: theme.accentSoft },
          ]}
        />
      )}
      {cashCents > 0 && (
        <View
          style={[
            styles.splitSeg,
            { flex: cashCents, backgroundColor: theme.cashTint },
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
  onPress,
}: {
  icon: React.ComponentProps<typeof SymbolView>['name'];
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle: string;
  amount: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const content = (
    <>
      <IconBadge name={icon} color={iconColor} backgroundColor={iconBg} />
      <View style={styles.flexOne}>
        <Text style={[styles.rowTitle, { color: theme.label }]}>{title}</Text>
        <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
          {subtitle}
        </Text>
      </View>
      <View style={styles.tappableLabelRow}>
        <Text style={[styles.rowAmount, styles.tabular, { color: theme.label }]}>
          {amount}
        </Text>
        {onPress && (
          <SymbolView
            name={{
              ios: 'chevron.right',
              android: 'chevron_right',
              web: 'chevron_right',
            }}
            tintColor={theme.tertiaryLabel}
            size={12}
          />
        )}
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.splitRow,
          pressed && { backgroundColor: theme.surfaceTertiary },
        ]}>
        {content}
      </Pressable>
    );
  }
  return <View style={styles.splitRow}>{content}</View>;
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 116,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  largeTitle: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  glassIconWrap: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  iconOnlyPill: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importPillGlass: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  importPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 13,
    height: 36,
    gap: 6,
  },
  importPillText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  cycleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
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
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 2,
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
  // Hero Card (Apple Card + Deep Blue Card)
  heroCard: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 10,
  },
  heroLabelSmall: {
    fontSize: 13,
    fontWeight: '500',
  },
  heroBalance: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginTop: 2,
  },
  paceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  paceChipInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  paceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  paceText: {
    fontSize: 12,
    fontWeight: '600',
  },
  heroMain: {
    paddingHorizontal: 20,
    paddingBottom: 18,
    gap: 4,
  },
  heroFigureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  heroFigure: {
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -1.4,
    lineHeight: 46,
  },
  heroUnit: {
    fontSize: 17,
    fontWeight: '500',
  },
  heroSubline: {
    fontSize: 14,
    marginTop: 2,
  },
  meterWrap: {
    marginTop: 12,
    gap: 6,
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingVertical: 13,
  },
  footerCol: {
    flex: 1,
    paddingHorizontal: 14,
    gap: 2,
  },
  footerMetric: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  verticalDivider: {
    width: StyleSheet.hairlineWidth,
    marginVertical: 4,
  },
  // Borderless Canvas Hero (Apple Cash style)
  borderlessWrap: {
    paddingHorizontal: 2,
    paddingTop: 4,
    gap: 12,
  },
  borderlessTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  borderlessBalance: {
    fontSize: 42,
    fontWeight: '700',
    letterSpacing: -1.5,
    lineHeight: 48,
    marginTop: 2,
  },
  borderlessPaceGlass: {
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 6,
  },
  borderlessSafeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  borderlessSafeGlass: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  borderlessSafePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 32,
    gap: 6,
  },
  borderlessSafeAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  // Shared layout helpers
  tappableLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  microHint: {
    fontSize: 11,
    fontWeight: '600',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  splitBarHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  splitBarTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 2,
  },
  splitSeg: {
    height: '100%',
    borderRadius: 3,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 58,
    gap: 12,
  },
  subDayBadge: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subDayNum: {
    fontSize: 11,
    fontWeight: '700',
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  rowAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  fixedPreviewBody: {
    padding: 16,
    gap: 12,
  },
  metricVal: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 2,
  },
  textAction: {
    fontSize: 15,
    fontWeight: '600',
  },
  coachLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 10,
  },
  coachVerdictWrap: {
    padding: 16,
  },
  coachVerdict: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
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
  // Income Sheet
  sheetScroll: {
    padding: 16,
    paddingBottom: 40,
    gap: 10,
  },
  sheetHero: {
    padding: 18,
    gap: 4,
  },
  sheetHeroAmount: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1,
  },
  emptyHistory: {
    padding: 16,
  },
  depositRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 58,
    gap: 12,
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
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
