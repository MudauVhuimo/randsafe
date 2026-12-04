import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { getSafeToSpend, updateIncomeBucket } from '@/src/api/client';
import type {
  DepositItem,
  IncomeBucket,
  SafeToSpendResponse,
} from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  hapticSuccess,
  SectionFooter,
  SegmentedControl,
} from '@/src/components/AppleUI';
import { ChevronRightIcon } from '@/src/components/RandsafeIcons';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import { formatCycleLabel, formatDateTime, formatZar } from '@/src/utils/format';

const INCOME_BUCKET_OPTIONS: { value: IncomeBucket; label: string }[] = [
  { value: 'ALLOWANCE', label: 'Allowance' },
  { value: 'EXTRA', label: 'Extra' },
  { value: 'EXCLUDED', label: 'Exclude' },
];

function resolveBucket(
  dep: DepositItem,
  optimistic: Record<string, IncomeBucket>
): IncomeBucket {
  if (optimistic[dep.id]) return optimistic[dep.id];
  if (dep.incomeBucket) return dep.incomeBucket;
  if (dep.category.slug === 'income-allowance') return 'ALLOWANCE';
  if (dep.category.slug === 'extra-money') return 'EXTRA';
  return 'EXCLUDED';
}

export default function MoneyInScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { cycleKey } = useLocalSearchParams<{ cycleKey?: string }>();
  const { apiConfig, isHydrated, dataVersion, bumpDataVersion } =
    useAppConfig();

  const [dashboard, setDashboard] = useState<SafeToSpendResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [optimisticBuckets, setOptimisticBuckets] = useState<
    Record<string, IncomeBucket>
  >({});
  const [error, setError] = useState<string | null>(null);

  const loadCycle = useCallback(
    async (isPull = false) => {
      if (!isHydrated) return;
      if (isPull) setRefreshing(true);
      else if (!dashboard) setLoading(true);
      setError(null);
      try {
        const res = await getSafeToSpend(
          apiConfig,
          typeof cycleKey === 'string' && cycleKey.length > 0
            ? cycleKey
            : undefined
        );
        setDashboard(res);
        setOptimisticBuckets({});
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load cycle deposits'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apiConfig, cycleKey, isHydrated]
  );

  useEffect(() => {
    void loadCycle(false);
  }, [loadCycle, dataVersion]);

  async function handleSetBucket(deposit: DepositItem, next: IncomeBucket) {
    setError(null);
    setOptimisticBuckets((prev) => ({ ...prev, [deposit.id]: next }));
    try {
      await updateIncomeBucket(apiConfig, deposit.id, next);
      hapticSuccess();
      bumpDataVersion();
    } catch (err) {
      setOptimisticBuckets((prev) => {
        const copy = { ...prev };
        delete copy[deposit.id];
        return copy;
      });
      setError(
        err instanceof Error ? err.message : 'Unable to update deposit bucket'
      );
    }
  }

  // Live optimistic totals so the hero number responds on the exact frame the user taps!
  const totals = useMemo(() => {
    if (!dashboard) {
      return { allowance: 0, extra: 0, excluded: 0 };
    }
    let allowance = 0;
    let extra = 0;
    let excluded = 0;
    for (const dep of dashboard.cycleDeposits) {
      const b = resolveBucket(dep, optimisticBuckets);
      if (b === 'ALLOWANCE') allowance += dep.amountCents;
      else if (b === 'EXTRA') extra += dep.amountCents;
      else excluded += dep.amountCents;
    }
    return { allowance, extra, excluded };
  }, [dashboard, optimisticBuckets]);

  const title = dashboard
    ? `Money In · ${formatCycleLabel(dashboard.cycleKey)}`
    : 'Money In';

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ScrollView
        style={[styles.screen, { backgroundColor: theme.groupedBg }]}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadCycle(true)}
            tintColor={theme.tint}
          />
        }>
        {loading && !dashboard ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.tint} />
          </View>
        ) : dashboard ? (
          <>
            <GroupedCard style={styles.hero}>
              <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
                Allowance + extra money ({formatCycleLabel(dashboard.cycleKey)})
              </Text>
              <Text
                style={[
                  styles.heroAmount,
                  styles.tabular,
                  { color: theme.label },
                ]}>
                {formatZar(totals.allowance + totals.extra)}
              </Text>
              <Text
                style={[
                  styles.footnote,
                  styles.tabular,
                  { color: theme.secondaryLabel },
                ]}>
                Allowance {formatZar(totals.allowance, { wholeRands: true })}
                {totals.extra > 0
                  ? ` · Extra ${formatZar(totals.extra, { wholeRands: true })}`
                  : ''}
                {totals.excluded > 0
                  ? ` · ${formatZar(totals.excluded, { wholeRands: true })} excluded`
                  : ''}
              </Text>
            </GroupedCard>

            <SectionFooter text="Only your recurring Allowance sets your savings target. Flip extra spending money (e.g. takeaway cash from family) to Extra so it adds 100% to your budget without flagging you over budget." />

            {error && (
              <GroupedCard style={styles.errorCard}>
                <Text style={[styles.footnote, { color: theme.destructive }]}>
                  {error}
                </Text>
              </GroupedCard>
            )}

            <GroupedCard>
              {dashboard.cycleDeposits.length === 0 ? (
                <View style={styles.emptyBlock}>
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
                  const currentBucket = resolveBucket(dep, optimisticBuckets);
                  return (
                    <React.Fragment key={dep.id}>
                      {idx > 0 && <HairlineSeparator insetLeft={16} />}
                      <View style={styles.depositBlock}>
                        <Pressable
                          onPress={() => {
                            hapticSelection();
                            router.push({
                              pathname: '/transaction/[id]',
                              params: { id: dep.id },
                            });
                          }}
                          style={({ pressed }) => [
                            styles.rowBetween,
                            pressed && { opacity: 0.7 },
                          ]}>
                          <View style={styles.flexOne}>
                            <Text
                              style={[styles.rowTitle, { color: theme.label }]}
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
                          <View style={styles.amountGroup}>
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
                            <ChevronRightIcon
                              size={11}
                              color={theme.tertiaryLabel}
                            />
                          </View>
                        </Pressable>

                        <SegmentedControl
                          options={INCOME_BUCKET_OPTIONS}
                          value={currentBucket}
                          onChange={(next) => void handleSetBucket(dep, next)}
                        />
                      </View>
                    </React.Fragment>
                  );
                })
              )}
            </GroupedCard>
          </>
        ) : (
          error && (
            <GroupedCard style={styles.errorCard}>
              <Text style={[styles.footnote, { color: theme.destructive }]}>
                {error}
              </Text>
            </GroupedCard>
          )
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    padding: 16,
    paddingBottom: 48,
    gap: 12,
  },
  center: {
    padding: 36,
    alignItems: 'center',
  },
  hero: {
    padding: 18,
    gap: 4,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1,
  },
  errorCard: {
    padding: 14,
  },
  emptyBlock: {
    padding: 18,
  },
  depositBlock: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  subheadline: {
    fontSize: 15,
    lineHeight: 20,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
