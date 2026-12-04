import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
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

import { listTransactions, type TransactionSearchParams } from '@/src/api/client';
import type {
  EntryType,
  SpendingGroup,
  TransactionDto,
  TransactionSort,
} from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
} from '@/src/components/AppleUI';
import { ChevronRightIcon } from '@/src/components/RandsafeIcons';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import { formatDateTime, formatZar } from '@/src/utils/format';

function singleParam(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0];
  return val;
}

export default function DrilldownScreen() {
  const router = useRouter();
  const theme = useTheme();
  const params = useLocalSearchParams();
  const { apiConfig, isHydrated, dataVersion } = useAppConfig();

  const title = singleParam(params.title) || 'Transactions';
  const subtitle = singleParam(params.subtitle);
  const from = singleParam(params.from);
  const to = singleParam(params.to);
  const categoryIdRaw = singleParam(params.categoryId);
  const entryType = singleParam(params.entryType) as EntryType | undefined;
  const spendingGroup = singleParam(params.spendingGroup) as
    | SpendingGroup
    | undefined;
  const displayName = singleParam(params.displayName);
  const search = singleParam(params.search);
  const pendingOnly = singleParam(params.pendingOnly) === 'true';
  const recurringOnly = singleParam(params.recurringOnly) === 'true';
  const maxAbsRaw = singleParam(params.maxAbsAmountCents);
  const sort =
    (singleParam(params.sort) as TransactionSort | undefined) ?? 'date_desc';

  const [items, setItems] = useState<TransactionDto[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [serverTotalCents, setServerTotalCents] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(
    async (isPull = false) => {
      if (!isHydrated) return;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const query: TransactionSearchParams = {
          from: from || undefined,
          to: to || undefined,
          categoryId: categoryIdRaw ? Number(categoryIdRaw) : undefined,
          entryType: entryType || undefined,
          spendingGroup: spendingGroup || undefined,
          displayName: displayName || undefined,
          search: search || undefined,
          pendingOnly: pendingOnly || undefined,
          recurringOnly: recurringOnly || undefined,
          maxAbsAmountCents: maxAbsRaw ? Number(maxAbsRaw) : undefined,
          sort,
          page: 0,
          size: 200,
        };
        const res = await listTransactions(apiConfig, query);
        setItems(res.items);
        setTotalElements(res.totalElements);
        setServerTotalCents(res.totalAmountCents ?? null);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load transactions'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      apiConfig,
      categoryIdRaw,
      displayName,
      entryType,
      from,
      isHydrated,
      maxAbsRaw,
      pendingOnly,
      recurringOnly,
      search,
      sort,
      spendingGroup,
      to,
    ]
  );

  useEffect(() => {
    void loadItems(false);
  }, [loadItems, dataVersion]);

  const totalSignedCents =
    serverTotalCents ?? items.reduce((acc, t) => acc + t.amountCents, 0);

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
            onRefresh={() => loadItems(true)}
            tintColor={theme.tint}
          />
        }>
        <GroupedCard style={styles.summaryCard}>
          {subtitle ? (
            <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
              {subtitle}
            </Text>
          ) : null}
          <Text
            style={[
              styles.summaryTotal,
              styles.tabular,
              { color: theme.label },
            ]}>
            {formatZar(Math.abs(totalSignedCents))}
          </Text>
          <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
            {totalElements}{' '}
            {totalElements === 1 ? 'transaction' : 'transactions'} · Tap any row
            for details
          </Text>
        </GroupedCard>

        {error && (
          <GroupedCard style={styles.summaryCard}>
            <Text style={[styles.footnote, { color: theme.destructive }]}>
              {error}
            </Text>
          </GroupedCard>
        )}

        {loading && items.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={theme.tint} />
          </View>
        ) : items.length === 0 ? (
          <GroupedCard style={styles.summaryCard}>
            <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
              No matching transactions found.
            </Text>
          </GroupedCard>
        ) : (
          <GroupedCard>
            {items.map((tx, idx) => (
              <React.Fragment key={tx.id}>
                {idx > 0 && <HairlineSeparator insetLeft={34} />}
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    router.push({
                      pathname: '/transaction/[id]',
                      params: { id: tx.id },
                    });
                  }}
                  style={({ pressed }) => [
                    styles.txRow,
                    pressed && { backgroundColor: theme.surfaceTertiary },
                  ]}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: tx.category.colorHex },
                    ]}
                  />
                  <View style={styles.flexOne}>
                    <Text
                      style={[styles.txTitle, { color: theme.label }]}
                      numberOfLines={1}>
                      {tx.displayName || tx.description}
                    </Text>
                    <Text
                      style={[styles.footnote, { color: theme.secondaryLabel }]}
                      numberOfLines={1}>
                      {tx.category.name} · {formatDateTime(tx.transactionAt)}
                    </Text>
                  </View>
                  <View style={styles.amountGroup}>
                    <Text
                      style={[
                        styles.txAmount,
                        styles.tabular,
                        {
                          color:
                            tx.amountCents > 0 ? theme.positive : theme.label,
                        },
                      ]}>
                      {formatZar(tx.amountCents, { showPlus: true })}
                    </Text>
                    <ChevronRightIcon size={11} color={theme.tertiaryLabel} />
                  </View>
                </Pressable>
              </React.Fragment>
            ))}
          </GroupedCard>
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
    gap: 14,
    paddingBottom: 48,
  },
  summaryCard: {
    padding: 18,
    gap: 5,
  },
  summaryTotal: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.9,
  },
  loadingWrap: {
    padding: 32,
    alignItems: 'center',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 58,
    gap: 12,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  txTitle: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '600',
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
