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
  RandsafeMark,
  SectionFooter,
  SectionHeader,
  SheetHeader,
} from '@/src/components/AppleUI';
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
  suggestRulePattern,
} from '@/src/utils/format';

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

  // Interactive Drill-Down Sheets
  const [incomeSheetOpen, setIncomeSheetOpen] = useState(false);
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
        // Keep primary vault balance & budget visible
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
    includeAsIncome: boolean,
    alwaysApply = false
  ) {
    const incomeCat = categories.find((c) => c.slug === 'income-allowance');
    const passThroughCat = categories.find((c) => c.slug === 'reimbursements');
    const target = includeAsIncome ? incomeCat : passThroughCat;
    if (!target) return;

    setTogglingDepositId(deposit.id);
    try {
      await recategoriseTransaction(apiConfig, deposit.id, {
        categoryId: target.id,
        createRule: alwaysApply,
        rulePattern: alwaysApply
          ? suggestRulePattern(deposit.description)
          : null,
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
  const paceStatus = overBudget
    ? { label: 'Over budget', color: '#FF7B72' }
    : spendProgressPct > timeProgressPct + 12
      ? { label: 'Ahead of pace', color: '#F5C451' }
      : { label: 'On pace', color: '#5AE39A' };

  const intensityLabel = dashboard
    ? `${dashboard.savingsIntensity.charAt(0)}${dashboard.savingsIntensity
        .slice(1)
        .toLowerCase()} · ${dashboard.surplusSavePercent}%`
    : '';

  const totalAvgSpend = analytics
    ? analytics.avgMonthlyEssentialCents + analytics.avgMonthlyDiscretionaryCents
    : 0;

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
        {/* Branded Apple Top Bar with iOS 26 Liquid Glass Action Pill */}
        <View style={styles.headerRow}>
          <View style={styles.brandGroup}>
            <RandsafeMark size={30} />
            <Text style={[styles.largeTitle, { color: theme.label }]}>
              Randsafe
            </Text>
          </View>
          <LiquidGlassSurface
            style={styles.importPillGlass}
            fallbackBg={theme.tintSoft}>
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

        {/* Month-by-Month Cycle Bar (Liquid Glass pill on iOS 26) */}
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
              Import a Capitec CSV file to calculate your available balance,
              daily safe spend, and monthly averages.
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
            {/* BESPOKE RANDSAFE RESERVE VAULT CARD — Signature Brand Artifact */}
            <Animated.View
              entering={FadeInDown.duration(340)}
              style={[
                styles.vaultCard,
                {
                  backgroundColor: theme.vaultBg,
                  borderColor: theme.vaultBorder,
                },
                theme.cardShadow,
              ]}>
              {/* Subtle top highlight sheen */}
              <View style={styles.vaultTopRow}>
                <View>
                  <Text
                    style={[
                      styles.vaultLabelSmall,
                      { color: theme.vaultSecondary },
                    ]}>
                    Available balance
                  </Text>
                  <Text
                    style={[
                      styles.vaultBalance,
                      styles.tabular,
                      { color: theme.vaultText },
                    ]}>
                    {formatZar(dashboard.currentBalanceCents)}
                  </Text>
                </View>

                <View
                  style={[
                    styles.vaultPaceChip,
                    { backgroundColor: theme.vaultSurface },
                  ]}>
                  <View
                    style={[
                      styles.paceDot,
                      { backgroundColor: paceStatus.color },
                    ]}
                  />
                  <Text
                    style={[
                      styles.vaultPaceText,
                      { color: paceStatus.color },
                    ]}>
                    {paceStatus.label}
                  </Text>
                </View>
              </View>

              {/* Center Safe-to-Spend Hero Figure */}
              <View style={styles.vaultMain}>
                <Text
                  style={[
                    styles.vaultLabelSmall,
                    { color: theme.vaultSecondary },
                  ]}>
                  Safe to spend today
                </Text>
                <View style={styles.heroFigureRow}>
                  <Text
                    style={[
                      styles.heroFigure,
                      {
                        color: overBudget ? '#FF8A80' : theme.vaultText,
                      },
                    ]}>
                    {formatZar(dashboard.safeToSpendPerDayCents)}
                  </Text>
                  <Text
                    style={[
                      styles.heroUnit,
                      { color: theme.vaultSecondary },
                    ]}>
                    /day
                  </Text>
                </View>
                <Text
                  style={[
                    styles.vaultSubline,
                    styles.tabular,
                    { color: theme.vaultSecondary },
                  ]}>
                  {overBudget
                    ? `Over spendable pool by ${formatZar(Math.abs(dashboard.remainingBudgetCents))}`
                    : `${formatZar(dashboard.remainingBudgetCents)} remaining until ${formatShortDate(dashboard.nextPayday)}`}
                </Text>

                {/* Animated Pace Gauge with Gold Today Marker */}
                <View style={styles.meterWrap}>
                  <AnimatedProgressBar
                    percent={spendProgressPct}
                    color={paceStatus.color}
                    trackColor={theme.vaultTrack}
                    height={6}
                    markerPercent={timeProgressPct}
                    markerColor={theme.vaultGold}
                  />
                  <View style={styles.rowBetween}>
                    <Text
                      style={[
                        styles.vaultCaption,
                        styles.tabular,
                        { color: theme.vaultSecondary },
                      ]}>
                      {spendProgressPct}% spent · Day {dashboard.daysElapsed}/
                      {dashboard.totalDays}
                    </Text>
                    <Text
                      style={[
                        styles.vaultCaption,
                        styles.tabular,
                        { color: theme.vaultGold },
                      ]}>
                      {intensityLabel}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Clickable Footer Strip inside Vault Card */}
              <View
                style={[
                  styles.vaultFooter,
                  {
                    backgroundColor: theme.vaultSurface,
                    borderTopColor: theme.vaultBorder,
                  },
                ]}>
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    setIncomeSheetOpen(true);
                  }}
                  style={({ pressed }) => [
                    styles.footerCol,
                    pressed && { opacity: 0.65 },
                  ]}>
                  <View style={styles.tappableLabelRow}>
                    <Text
                      style={[
                        styles.vaultCaption,
                        { color: theme.vaultSecondary },
                      ]}>
                      Income
                    </Text>
                    <SymbolView
                      name={{
                        ios: 'chevron.right',
                        android: 'chevron_right',
                        web: 'chevron_right',
                      }}
                      tintColor={theme.vaultGold}
                      size={10}
                    />
                  </View>
                  <Text
                    style={[
                      styles.vaultMetric,
                      styles.tabular,
                      { color: theme.vaultText },
                    ]}>
                    {formatZar(dashboard.cycleIncomeCents, { wholeRands: true })}
                  </Text>
                  {dashboard.excludedDepositsCents > 0 ? (
                    <Text
                      style={[
                        styles.microHint,
                        { color: theme.vaultGold },
                      ]}>
                      excl.{' '}
                      {formatZar(dashboard.excludedDepositsCents, {
                        wholeRands: true,
                      })}
                    </Text>
                  ) : dashboard.cycleDeposits.length > 1 ? (
                    <Text style={[styles.microHint, { color: theme.vaultGold }]}>
                      {dashboard.cycleDeposits.length} deposits
                    </Text>
                  ) : null}
                </Pressable>

                <View
                  style={[
                    styles.verticalDivider,
                    { backgroundColor: theme.vaultBorder },
                  ]}
                />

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
                  style={({ pressed }) => [
                    styles.footerCol,
                    pressed && { opacity: 0.65 },
                  ]}>
                  <View style={styles.tappableLabelRow}>
                    <Text
                      style={[
                        styles.vaultCaption,
                        { color: theme.vaultSecondary },
                      ]}>
                      Spent
                    </Text>
                    <SymbolView
                      name={{
                        ios: 'chevron.right',
                        android: 'chevron_right',
                        web: 'chevron_right',
                      }}
                      tintColor={theme.vaultSecondary}
                      size={10}
                    />
                  </View>
                  <Text
                    style={[
                      styles.vaultMetric,
                      styles.tabular,
                      { color: theme.vaultText },
                    ]}>
                    {formatZar(dashboard.totalSpentCents, { wholeRands: true })}
                  </Text>
                </Pressable>

                <View
                  style={[
                    styles.verticalDivider,
                    { backgroundColor: theme.vaultBorder },
                  ]}
                />

                <Pressable
                  onPress={() => {
                    hapticSelection();
                    router.push('/settings');
                  }}
                  style={({ pressed }) => [
                    styles.footerCol,
                    pressed && { opacity: 0.65 },
                  ]}>
                  <Text
                    style={[
                      styles.vaultCaption,
                      { color: theme.vaultSecondary },
                    ]}>
                    Save target
                  </Text>
                  <Text
                    style={[
                      styles.vaultMetric,
                      styles.tabular,
                      { color: theme.vaultGold },
                    ]}>
                    {formatZar(dashboard.autoSaveTargetCents, {
                      wholeRands: true,
                    })}
                  </Text>
                </Pressable>
              </View>
            </Animated.View>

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
                subtitle={`${formatZar(dashboard.paydayPlan.recurringSubscriptionsCents, { wholeRands: true })} recurring + R100 buffer`}
                amount={formatZar(dashboard.paydayPlan.keepOnCardCents, {
                  wholeRands: true,
                })}
                onPress={() => {
                  hapticSelection();
                  setDrilldown({
                    title: 'Recurring subscriptions',
                    subtitle: 'Detected recurring charges & subscriptions',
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
                iconColor={theme.gold}
                iconBg={theme.goldSoft}
                title="Withdraw as cash"
                subtitle="Physical cash for daily spend"
                amount={formatZar(dashboard.paydayPlan.withdrawAsCashCents, {
                  wholeRands: true,
                })}
              />
            </GroupedCard>

            {/* Payday-Relative Subscription Schedule — Never Get Caught Off Guard */}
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
                                search: sub.merchant,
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
                                  : theme.warningSoft,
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
                                  { color: theme.warning },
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
                            backgroundColor: theme.blue,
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
                            { color: theme.blue },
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

      {/* Universal Clickable Drilldown Sheet */}
      <TransactionsDrilldownSheet
        query={drilldown}
        onClose={() => setDrilldown(null)}
      />

      {/* Cycle Income Inspector PageSheet */}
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
                  Counted as allowance income (
                  {formatCycleLabel(dashboard.cycleKey)})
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
                    {formatZar(dashboard.excludedDepositsCents)} excluded as
                    repayments or pass-through
                  </Text>
                )}
              </GroupedCard>

              <SectionFooter text="Turn off the switch for friend repayments, refunds, or money sent to buy a specific item so they don't inflate your Safe-to-Spend budget." />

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
                    const busy = togglingDepositId === dep.id;
                    return (
                      <React.Fragment key={dep.id}>
                        {idx > 0 && <HairlineSeparator insetLeft={16} />}
                        <View style={styles.depositRow}>
                          <View style={styles.flexOne}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}
                              numberOfLines={1}>
                              {dep.description}
                            </Text>
                            <Text
                              style={[
                                styles.footnote,
                                styles.tabular,
                                { color: theme.secondaryLabel },
                              ]}>
                              {formatZar(dep.amountCents, { showPlus: true })} ·{' '}
                              {formatDateTime(dep.transactionAt)}
                            </Text>
                            {!dep.countedAsIncome && (
                              <Pressable
                                onPress={() =>
                                  handleToggleDeposit(dep, false, true)
                                }
                                style={styles.alwaysRuleBtn}>
                                <Text
                                  style={[
                                    styles.caption,
                                    { color: theme.tint, fontWeight: '600' },
                                  ]}>
                                  Always exclude this sender
                                </Text>
                              </Pressable>
                            )}
                          </View>
                          {busy ? (
                            <ActivityIndicator size="small" color={theme.tint} />
                          ) : (
                            <Switch
                              value={dep.countedAsIncome}
                              onValueChange={(nextVal) =>
                                handleToggleDeposit(dep, nextVal, false)
                              }
                              trackColor={{
                                false: theme.surfaceSecondary,
                                true: theme.tint,
                              }}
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
            { flex: cashCents, backgroundColor: theme.gold },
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
  largeTitle: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.6,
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
  // Signature Randsafe Vault Card
  vaultCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  vaultTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 10,
  },
  vaultLabelSmall: {
    fontSize: 13,
    fontWeight: '500',
  },
  vaultBalance: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginTop: 2,
  },
  vaultPaceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  paceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  vaultPaceText: {
    fontSize: 12,
    fontWeight: '600',
  },
  vaultMain: {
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
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: {
    fontSize: 19,
    fontWeight: '500',
  },
  vaultSubline: {
    fontSize: 14,
  },
  meterWrap: {
    marginTop: 10,
    gap: 6,
  },
  vaultCaption: {
    fontSize: 12,
    fontWeight: '500',
  },
  vaultFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  vaultMetric: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  footerCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    gap: 2,
  },
  tappableLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  verticalDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  microHint: {
    fontSize: 11,
    fontWeight: '500',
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
  fixedPreviewBody: {
    padding: 16,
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
  sheetScroll: {
    padding: 16,
    gap: 12,
    paddingBottom: 40,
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
    padding: 18,
  },
  depositRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 62,
    gap: 12,
  },
  alwaysRuleBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  headline: {
    fontSize: 17,
    fontWeight: '600',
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
