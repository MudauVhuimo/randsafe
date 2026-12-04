import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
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
  IncomeBucket,
  SafeToSpendResponse,
} from '@/src/api/types';
import {
  AnimatedProgressBar,
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  hapticSuccess,
  LiquidGlassSurface,
  PrimaryButton,
  SectionFooter,
  SectionHeader,
  SegmentedControl,
  SheetHeader,
} from '@/src/components/AppleUI';
import {
  CardIcon,
  CashNoteIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DueClockGlyph,
  OnPaceGlyph,
  OverAlertGlyph,
  StatusInline,
  SubscriptionArcIcon,
  UploadArrowIcon,
  VaultLockIcon,
} from '@/src/components/RandsafeIcons';
import {
  type DrilldownQuery,
  TransactionsDrilldownSheet,
} from '@/src/components/TransactionsDrilldownSheet';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  formatCycleLabel,
  formatDateTime,
  formatShortDate,
  formatZar,
  shiftCycleKey,
} from '@/src/utils/format';

const INCOME_BUCKET_OPTIONS: { value: IncomeBucket; label: string }[] = [
  { value: 'ALLOWANCE', label: 'Allowance' },
  { value: 'EXTRA', label: 'Extra' },
  { value: 'EXCLUDED', label: 'Exclude' },
];

export default function TodayScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion, bumpDataVersion } =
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

  const [incomeSheetOpen, setIncomeSheetOpen] = useState(false);
  const [updatingDepositId, setUpdatingDepositId] = useState<string | null>(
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

  async function handleSetDepositBucket(
    deposit: DepositItem,
    nextBucket: IncomeBucket
  ) {
    const slug =
      nextBucket === 'ALLOWANCE'
        ? 'income-allowance'
        : nextBucket === 'EXTRA'
          ? 'extra-money'
          : 'reimbursements';
    const target = categories.find((c) => c.slug === slug);
    if (!target || target.id === deposit.category.id) return;

    setUpdatingDepositId(deposit.id);
    try {
      await recategoriseTransaction(apiConfig, deposit.id, {
        categoryId: target.id,
        createRule: false,
        rulePattern: null,
      });
      hapticSuccess();
      bumpDataVersion();
    } finally {
      setUpdatingDepositId(null);
    }
  }

  const hasTransactions =
    dashboard !== null &&
    (dashboard.cycleIncomeCents > 0 ||
      (dashboard.extraIncomeCents ?? 0) > 0 ||
      dashboard.excludedDepositsCents > 0 ||
      dashboard.totalSpentCents > 0 ||
      dashboard.currentBalanceCents !== 0);

  const extraCents = dashboard?.extraIncomeCents ?? 0;
  const spendablePoolCents = dashboard
    ? Math.max(
        1,
        Math.max(0, dashboard.cycleIncomeCents - dashboard.autoSaveTargetCents) +
          extraCents
      )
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

  const statusKind: 'ok' | 'warn' | 'alert' = overBudget
    ? 'alert'
    : aheadOfPace
      ? 'warn'
      : 'ok';
  const statusLabel = overBudget
    ? 'Over budget'
    : aheadOfPace
      ? 'Ahead of pace'
      : 'On pace';
  const statusColor = overBudget
    ? theme.destructive
    : aheadOfPace
      ? theme.warning
      : theme.tint;

  const totalAvgSpend = analytics
    ? analytics.avgMonthlyEssentialCents + analytics.avgMonthlyDiscretionaryCents
    : 0;

  const fundsSummaryLabel = dashboard
    ? extraCents > 0
      ? `${formatZar(dashboard.cycleIncomeCents, { wholeRands: true })} + ${formatZar(extraCents, { wholeRands: true })} extra`
      : formatZar(dashboard.cycleIncomeCents, { wholeRands: true })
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
        {/* Clean Editorial Header: No Logo, Bold Title + Inline Cycle Subtitle + Pure White Liquid Glass Import */}
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            <Text style={[styles.largeTitle, { color: theme.label }]}>
              Today
            </Text>
            <View style={styles.subtitleRow}>
              <Pressable
                onPress={() => handleStepCycle(-1)}
                hitSlop={10}
                style={styles.inlineChevron}>
                <ChevronLeftIcon size={12} color={theme.secondaryLabel} />
              </Pressable>
              <Pressable
                onPress={() => {
                  if (selectedCycle) {
                    hapticSelection();
                    setSelectedCycle(undefined);
                  }
                }}>
                <Text
                  style={[
                    styles.headerSub,
                    styles.tabular,
                    { color: theme.secondaryLabel },
                  ]}>
                  {dashboard
                    ? `${formatCycleLabel(dashboard.cycleKey)} · ${dashboard.daysRemaining}d left`
                    : selectedCycle ?? 'Current cycle'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => handleStepCycle(1)}
                hitSlop={10}
                style={styles.inlineChevron}>
                <ChevronRightIcon size={12} color={theme.secondaryLabel} />
              </Pressable>
            </View>
          </View>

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
              <UploadArrowIcon size={14} color={theme.glassContent} />
              <Text
                style={[styles.importPillText, { color: theme.glassContent }]}>
                Import
              </Text>
            </Pressable>
          </LiquidGlassSurface>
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
              <OverAlertGlyph size={20} color={theme.destructive} />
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
            <UploadArrowIcon size={26} color={theme.tint} />
            <Text style={[styles.emptyTitle, { color: theme.label }]}>
              No statement for {formatCycleLabel(dashboard.cycleKey)}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.secondaryLabel }]}>
              Import a Capitec CSV file to calculate your safe daily spend,
              payday split, and monthly averages automatically.
            </Text>
            <View style={styles.fullWidth}>
              <PrimaryButton
                label="Import Capitec CSV"
                onPress={() => router.push('/import')}
              />
            </View>
          </GroupedCard>
        )}

        {dashboard && hasTransactions && (
          <>
            {/* PURE APPLE CARD HERO — Calm 4-element hierarchy matching approved visual */}
            <Animated.View entering={FadeIn.duration(260)}>
              <GroupedCard style={styles.heroCard}>
                <View style={styles.rowBetween}>
                  <Text
                    style={[styles.heroLabel, { color: theme.secondaryLabel }]}>
                    Safe to spend today
                  </Text>
                  <StatusInline
                    kind={statusKind}
                    label={statusLabel}
                    color={statusColor}
                  />
                </View>

                <View style={styles.heroFigureRow}>
                  <Text
                    style={[
                      styles.heroFigure,
                      styles.tabular,
                      { color: overBudget ? theme.destructive : theme.label },
                    ]}>
                    {formatZar(dashboard.safeToSpendPerDayCents, {
                      wholeRands: true,
                    })}
                  </Text>
                  <Text
                    style={[styles.heroUnit, { color: theme.secondaryLabel }]}>
                    /day
                  </Text>
                </View>

                <View style={styles.heroBarWrap}>
                  <AnimatedProgressBar
                    percent={spendProgressPct}
                    color={overBudget ? theme.destructive : theme.tint}
                    trackColor={theme.surfaceSecondary}
                    height={4}
                  />
                </View>

                <View style={styles.heroMetaRow}>
                  <Pressable
                    onPress={() => {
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
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.heroMetaLink,
                      pressed && { opacity: 0.6 },
                    ]}>
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.secondaryLabel },
                      ]}>
                      Balance{' '}
                      {formatZar(dashboard.currentBalanceCents, {
                        wholeRands: true,
                      })}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setIncomeSheetOpen(true);
                    }}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.heroMetaLink,
                      pressed && { opacity: 0.6 },
                    ]}>
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.secondaryLabel },
                      ]}>
                      {fundsSummaryLabel}
                    </Text>
                    <ChevronRightIcon size={11} color={theme.tertiaryLabel} />
                  </Pressable>
                </View>
              </GroupedCard>
            </Animated.View>

            {/* Payday Plan — Unboxed Custom SVG List Rows */}
            <SectionHeader title="Payday plan" />
            <GroupedCard>
              <CleanListRow
                icon={<VaultLockIcon size={19} color={theme.tint} />}
                title="Lock in savings"
                subtitle={`Target ${dashboard.surplusSavePercent}% · saved ${formatZar(dashboard.actualSavedCents, { wholeRands: true })}`}
                amount={formatZar(dashboard.paydayPlan.lockInSavingsCents, {
                  wholeRands: true,
                })}
                onPress={() => {
                  hapticSelection();
                  router.push('/settings');
                }}
              />
              <HairlineSeparator insetLeft={48} />
              <CleanListRow
                icon={<CardIcon size={19} color={theme.secondaryLabel} />}
                title="Keep on card"
                subtitle={`${formatZar(dashboard.paydayPlan.recurringSubscriptionsCents, { wholeRands: true })} active subs + R100 buffer`}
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
              <HairlineSeparator insetLeft={48} />
              <CleanListRow
                icon={<CashNoteIcon size={19} color={theme.secondaryLabel} />}
                title="Withdraw as cash"
                subtitle="Physical cash for daily spend"
                amount={formatZar(dashboard.paydayPlan.withdrawAsCashCents, {
                  wholeRands: true,
                })}
              />
            </GroupedCard>

            {/* Active Digital Subscriptions — Unboxed Architectural Status Glyphs */}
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
                              : theme.tint,
                          fontWeight: '600',
                        },
                      ]}>
                      {dashboard.remainingSubscriptionsDueCents > 0
                        ? `${formatZar(dashboard.remainingSubscriptionsDueCents, { wholeRands: true })} due`
                        : 'All paid'}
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
                    const statusCol = sub.paidThisCycle
                      ? theme.tint
                      : sub.daysUntilDue <= 3
                        ? theme.destructive
                        : theme.warning;
                    const paydayOffset =
                      sub.daysAfterPayday === 0
                        ? 'Payday'
                        : `Payday +${sub.daysAfterPayday}d`;

                    const icon = sub.paidThisCycle ? (
                      <OnPaceGlyph size={18} color={theme.tint} />
                    ) : sub.daysUntilDue <= 5 ? (
                      <DueClockGlyph size={18} color={statusCol} />
                    ) : (
                      <SubscriptionArcIcon
                        size={18}
                        color={theme.secondaryLabel}
                      />
                    );

                    return (
                      <React.Fragment key={`${sub.merchant}-${idx}`}>
                        {idx > 0 && <HairlineSeparator insetLeft={48} />}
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
                            styles.listRow,
                            pressed && {
                              backgroundColor: theme.surfaceTertiary,
                            },
                          ]}>
                          <View style={styles.iconSlot}>{icon}</View>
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
                                  color: statusCol,
                                  fontWeight: '600',
                                }}>
                                {dueLabel}
                              </Text>
                            </Text>
                          </View>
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
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </GroupedCard>
                {dashboard.remainingSubscriptionsDueCents > 0 && (
                  <SectionFooter
                    text={`Keep at least ${formatZar(dashboard.remainingSubscriptionsDueCents + 10_000, { wholeRands: true })} on your card (upcoming subscriptions + R100 buffer).`}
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
                            { color: theme.label },
                          ]}>
                          {formatZar(analytics.avgMonthlyEssentialCents, {
                            wholeRands: true,
                          })}
                          <Text
                            style={[
                              styles.caption,
                              { color: theme.secondaryLabel },
                            ]}>
                            /mo
                          </Text>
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
                          <Text
                            style={[
                              styles.caption,
                              { color: theme.secondaryLabel },
                            ]}>
                            /mo
                          </Text>
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                </GroupedCard>
              </>
            )}

            {/* Coach Brief — Pure Editorial Typography */}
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
                            <DueClockGlyph size={15} color={theme.warning} />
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
                            <OnPaceGlyph size={15} color={theme.tint} />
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
                          <AnimatedProgressBar
                            percent={env.percentUsed}
                            color={barColor}
                            trackColor={theme.surfaceSecondary}
                            height={4}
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

      {/* Universal Clickable Drilldown Sheet */}
      <TransactionsDrilldownSheet
        query={drilldown}
        onClose={() => setDrilldown(null)}
      />

      {/* 3-Way Cycle Money In Sheet (Allowance · Extra · Exclude) */}
      <Modal
        visible={incomeSheetOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setIncomeSheetOpen(false)}>
        <SafeAreaView
          style={[styles.safe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="Money In"
            onCancel={() => setIncomeSheetOpen(false)}
            onDone={() => setIncomeSheetOpen(false)}
            doneLabel="Done"
          />
          {dashboard && (
            <ScrollView contentContainerStyle={styles.sheetScroll}>
              <GroupedCard style={styles.sheetHero}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Allowance + extra money ({formatCycleLabel(dashboard.cycleKey)})
                </Text>
                <Text
                  style={[
                    styles.sheetHeroAmount,
                    styles.tabular,
                    { color: theme.label },
                  ]}>
                  {formatZar(dashboard.cycleIncomeCents + extraCents)}
                </Text>
                <Text
                  style={[
                    styles.footnote,
                    styles.tabular,
                    { color: theme.secondaryLabel },
                  ]}>
                  Allowance {formatZar(dashboard.cycleIncomeCents, { wholeRands: true })}
                  {extraCents > 0
                    ? ` · Extra ${formatZar(extraCents, { wholeRands: true })}`
                    : ''}
                  {dashboard.excludedDepositsCents > 0
                    ? ` · ${formatZar(dashboard.excludedDepositsCents, { wholeRands: true })} excluded`
                    : ''}
                </Text>
              </GroupedCard>

              <SectionFooter text="Only your recurring Allowance sets your savings target. Flip extra spending money (e.g. takeaway cash from family) to Extra so it adds 100% to your budget without flagging you over budget." />

              <GroupedCard>
                {dashboard.cycleDeposits.length === 0 ? (
                  <View style={styles.emptyHistory}>
                    <Text
                      style={[
                        styles.subheadline,
                        { color: theme.secondaryLabel },
                      ]}>
                      No deposits recorded in this cycle.
                    </Text>
                  </View>
                ) : (
                  dashboard.cycleDeposits.map((dep, idx) => {
                    const currentBucket: IncomeBucket =
                      dep.incomeBucket ??
                      (dep.category.slug === 'income-allowance'
                        ? 'ALLOWANCE'
                        : dep.category.slug === 'extra-money'
                          ? 'EXTRA'
                          : 'EXCLUDED');
                    const busy = updatingDepositId === dep.id;

                    return (
                      <React.Fragment key={dep.id}>
                        {idx > 0 && <HairlineSeparator insetLeft={16} />}
                        <View style={styles.depositBlock}>
                          <View style={styles.rowBetween}>
                            <View style={styles.flexOne}>
                              <Text
                                style={[
                                  styles.rowTitle,
                                  { color: theme.label },
                                ]}
                                numberOfLines={1}>
                                {dep.displayName || dep.description}
                              </Text>
                              <Text
                                style={[
                                  styles.footnote,
                                  styles.tabular,
                                  { color: theme.secondaryLabel },
                                ]}>
                                {formatDateTime(dep.transactionAt)}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.rowAmount,
                                styles.tabular,
                                {
                                  color:
                                    currentBucket === 'EXCLUDED'
                                      ? theme.secondaryLabel
                                      : theme.positive,
                                },
                              ]}>
                              {formatZar(dep.amountCents, { showPlus: true })}
                            </Text>
                          </View>

                          {busy ? (
                            <ActivityIndicator
                              size="small"
                              color={theme.tint}
                              style={{ alignSelf: 'flex-start' }}
                            />
                          ) : (
                            <SegmentedControl
                              options={INCOME_BUCKET_OPTIONS}
                              value={currentBucket}
                              onChange={(next) =>
                                void handleSetDepositBucket(dep, next)
                              }
                            />
                          )}
                        </View>
                      </React.Fragment>
                    );
                  })
                )}
              </GroupedCard>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function CleanListRow({
  icon,
  title,
  subtitle,
  amount,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  amount: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const content = (
    <>
      <View style={styles.iconSlot}>{icon}</View>
      <View style={styles.flexOne}>
        <Text style={[styles.rowTitle, { color: theme.label }]}>{title}</Text>
        <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
          {subtitle}
        </Text>
      </View>
      <Text style={[styles.rowAmount, styles.tabular, { color: theme.label }]}>
        {amount}
      </Text>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.listRow,
          pressed && { backgroundColor: theme.surfaceTertiary },
        ]}>
        {content}
      </Pressable>
    );
  }
  return <View style={styles.listRow}>{content}</View>;
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 116,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  titleBlock: {
    gap: 3,
  },
  largeTitle: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
    lineHeight: 36,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineChevron: {
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  headerSub: {
    fontSize: 13,
    fontWeight: '500',
  },
  importPillGlass: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  importPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 36,
    gap: 7,
  },
  importPillText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  // Pure Apple Card Hero (EXACT Screenshot 1 calm restraint)
  heroCard: {
    padding: 20,
    borderRadius: 22,
  },
  heroLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  heroFigureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 10,
  },
  heroFigure: {
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -1.5,
    lineHeight: 48,
  },
  heroUnit: {
    fontSize: 17,
    fontWeight: '500',
  },
  heroBarWrap: {
    marginTop: 16,
    marginBottom: 12,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroMetaLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  // Clean unboxed list rows
  listRow: {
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
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  rowAmount: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fixedPreviewBody: {
    padding: 16,
    gap: 12,
  },
  splitBarTrack: {
    flexDirection: 'row',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    gap: 3,
  },
  splitSeg: {
    height: '100%',
    borderRadius: 2,
  },
  metricVal: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 2,
  },
  textAction: {
    fontSize: 14,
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
    fontSize: 15,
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
  envelopeRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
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
    marginBottom: 12,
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
  // 3-Way Money In Sheet
  sheetScroll: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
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
  depositBlock: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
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
