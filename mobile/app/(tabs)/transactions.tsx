import { SymbolView } from 'expo-symbols';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  listCategories,
  listTransactions,
  recategoriseTransaction,
} from '@/src/api/client';
import type { CategoryDto, EntryType, TransactionDto } from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  hapticSuccess,
  SheetHeader,
} from '@/src/components/AppleUI';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  formatDateTime,
  formatZar,
  suggestRulePattern,
} from '@/src/utils/format';

type QuickFilter = 'ALL' | 'EXPENSE' | 'INCOME' | 'PENDING' | 'RECURRING';

const QUICK_FILTERS: { key: QuickFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'EXPENSE', label: 'Expenses' },
  { key: 'INCOME', label: 'Income' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'RECURRING', label: 'Recurring' },
];

export default function TransactionsScreen() {
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion, bumpDataVersion } =
    useAppConfig();

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [items, setItems] = useState<TransactionDto[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  );

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Recategorise PageSheet State
  const [editingTx, setEditingTx] = useState<TransactionDto | null>(null);
  const [pickedCatId, setPickedCatId] = useState<number | null>(null);
  const [createRule, setCreateRule] = useState(false);
  const [rulePattern, setRulePattern] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Live debounced iOS search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!isHydrated) return;
    void listCategories(apiConfig)
      .then(setCategories)
      .catch(() => {});
  }, [apiConfig, isHydrated, dataVersion]);

  const fetchPage = useCallback(
    async (targetPage: number, mode: 'replace' | 'append' | 'refresh') => {
      if (!isHydrated) return;
      if (mode === 'replace') setLoading(true);
      if (mode === 'append') setLoadingMore(true);
      if (mode === 'refresh') setRefreshing(true);
      setError(null);

      try {
        const entryType: EntryType | null =
          quickFilter === 'EXPENSE'
            ? 'EXPENSE'
            : quickFilter === 'INCOME'
              ? 'INCOME'
              : null;

        const res = await listTransactions(apiConfig, {
          search: debouncedSearch,
          categoryId: selectedCategoryId,
          entryType,
          pendingOnly: quickFilter === 'PENDING',
          recurringOnly: quickFilter === 'RECURRING',
          page: targetPage,
          size: 30,
        });

        setPage(res.page);
        setTotalPages(res.totalPages);
        setTotalElements(res.totalElements);
        setItems((prev) =>
          mode === 'append' ? [...prev, ...res.items] : res.items
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load transactions'
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [apiConfig, isHydrated, quickFilter, selectedCategoryId, debouncedSearch]
  );

  useEffect(() => {
    void fetchPage(0, 'replace');
  }, [fetchPage, dataVersion]);

  function openRecategorise(tx: TransactionDto) {
    hapticSelection();
    setEditingTx(tx);
    setPickedCatId(tx.category.id);
    setCreateRule(false);
    setRulePattern(suggestRulePattern(tx.description));
  }

  async function handleSaveRecategorise() {
    if (!editingTx || pickedCatId == null) return;
    setSavingEdit(true);
    try {
      const updated = await recategoriseTransaction(apiConfig, editingTx.id, {
        categoryId: pickedCatId,
        createRule,
        rulePattern: createRule ? rulePattern.trim() : null,
      });
      setItems((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      setEditingTx(null);
      hapticSuccess();
      bumpDataVersion();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update category'
      );
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.groupedBg }]}
      edges={['top']}>
      {/* Header + Native iOS Search Bar */}
      <View style={styles.topSection}>
        <View style={styles.titleRow}>
          <Text style={[styles.largeTitle, { color: theme.label }]}>
            Activity
          </Text>
          <Text
            style={[
              styles.countText,
              styles.tabular,
              { color: theme.secondaryLabel },
            ]}>
            {totalElements.toLocaleString('en-US').replace(/,/g, ' ')}
          </Text>
        </View>

        <View
          style={[
            styles.searchField,
            { backgroundColor: theme.surfaceSecondary },
          ]}>
          <SymbolView
            name={{
              ios: 'magnifyingglass',
              android: 'search',
              web: 'search',
            }}
            tintColor={theme.tertiaryLabel}
            size={16}
          />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            returnKeyType="search"
            placeholder="Search merchants"
            placeholderTextColor={theme.tertiaryLabel}
            style={[styles.searchInput, { color: theme.label }]}
          />
          {searchInput.length > 0 && (
            <Pressable
              onPress={() => {
                setSearchInput('');
                setDebouncedSearch('');
              }}
              hitSlop={10}>
              <SymbolView
                name={{
                  ios: 'xmark.circle.fill',
                  android: 'cancel',
                  web: 'cancel',
                }}
                tintColor={theme.tertiaryLabel}
                size={16}
              />
            </Pressable>
          )}
        </View>

        {/* Quick Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}>
          {QUICK_FILTERS.map((f) => {
            const active = quickFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  hapticSelection();
                  setQuickFilter(f.key);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.label : theme.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.filterPillText,
                    {
                      color: active
                        ? theme.isDark
                          ? '#000000'
                          : '#FFFFFF'
                        : theme.secondaryLabel,
                    },
                  ]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Category Filter Strip */}
        {categories.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => {
                hapticSelection();
                setSelectedCategoryId(null);
              }}
              style={[
                styles.catPill,
                {
                  backgroundColor:
                    selectedCategoryId === null
                      ? theme.tintSoft
                      : theme.surface,
                },
              ]}>
              <Text
                style={[
                  styles.catPillText,
                  {
                    color:
                      selectedCategoryId === null
                        ? theme.tint
                        : theme.secondaryLabel,
                  },
                ]}>
                All categories
              </Text>
            </Pressable>
            {categories.map((c) => {
              const active = selectedCategoryId === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    hapticSelection();
                    setSelectedCategoryId(active ? null : c.id);
                  }}
                  style={[
                    styles.catPill,
                    {
                      backgroundColor: active ? theme.tintSoft : theme.surface,
                    },
                  ]}>
                  <View
                    style={[styles.dot, { backgroundColor: c.colorHex }]}
                  />
                  <Text
                    style={[
                      styles.catPillText,
                      { color: active ? theme.tint : theme.secondaryLabel },
                    ]}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      {error && (
        <View style={styles.errorWrap}>
          <Text style={[styles.errorText, { color: theme.destructive }]}>
            {error}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={theme.tint} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchPage(0, 'refresh')}
              tintColor={theme.tint}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Text style={[styles.emptyTitle, { color: theme.label }]}>
                No transactions
              </Text>
              <Text style={[styles.emptyBody, { color: theme.secondaryLabel }]}>
                Import a Capitec statement or adjust your filters.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const isFirst = index === 0;
            const isLast = index === items.length - 1;
            const statusText = item.pending
              ? 'Pending'
              : item.recurring
                ? 'Recurring'
                : item.categoryLocked
                  ? 'Pinned'
                  : null;

            return (
              <View
                style={[
                  { backgroundColor: theme.surface },
                  isFirst && styles.rowFirst,
                  isLast && styles.rowLast,
                ]}>
                {index > 0 && <HairlineSeparator insetLeft={58} />}
                <Pressable
                  onPress={() => openRecategorise(item)}
                  style={({ pressed }) => [
                    styles.txRow,
                    pressed && {
                      backgroundColor: theme.surfaceTertiary,
                    },
                  ]}>
                  <View
                    style={[
                      styles.txIconCircle,
                      { backgroundColor: `${item.category.colorHex}1F` },
                    ]}>
                    <View
                      style={[
                        styles.txColorDot,
                        { backgroundColor: item.category.colorHex },
                      ]}
                    />
                  </View>

                  <View style={styles.txMiddle}>
                    <Text
                      style={[styles.txDesc, { color: theme.label }]}
                      numberOfLines={1}>
                      {item.description}
                    </Text>
                    <Text
                      style={[styles.txMeta, { color: theme.secondaryLabel }]}
                      numberOfLines={1}>
                      {item.category.name} ·{' '}
                      {formatDateTime(item.transactionAt)}
                      {statusText ? (
                        <Text
                          style={{
                            color: item.pending
                              ? theme.warning
                              : theme.tertiaryLabel,
                          }}>
                          {' '}
                          · {statusText}
                        </Text>
                      ) : null}
                    </Text>
                  </View>

                  <View style={styles.txRight}>
                    <Text
                      style={[
                        styles.txAmount,
                        styles.tabular,
                        {
                          color:
                            item.amountCents > 0 ? theme.positive : theme.label,
                        },
                      ]}>
                      {formatZar(item.amountCents, { showPlus: true })}
                    </Text>
                    <SymbolView
                      name={{
                        ios: 'chevron.right',
                        android: 'chevron_right',
                        web: 'chevron_right',
                      }}
                      tintColor={theme.tertiaryLabel}
                      size={12}
                    />
                  </View>
                </Pressable>
              </View>
            );
          }}
          ListFooterComponent={
            page + 1 < totalPages ? (
              <Pressable
                onPress={() => fetchPage(page + 1, 'append')}
                disabled={loadingMore}
                style={[
                  styles.loadMoreBtn,
                  { backgroundColor: theme.surface },
                ]}>
                {loadingMore ? (
                  <ActivityIndicator color={theme.tint} />
                ) : (
                  <Text style={[styles.loadMoreText, { color: theme.tint }]}>
                    Load more ({items.length} of {totalElements})
                  </Text>
                )}
              </Pressable>
            ) : undefined
          }
        />
      )}

      {/* Native iOS PageSheet Recategorise Modal */}
      <Modal
        visible={editingTx !== null}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setEditingTx(null)}>
        <SafeAreaView
          style={[styles.sheetSafe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="Category"
            onCancel={() => setEditingTx(null)}
            onDone={handleSaveRecategorise}
            saving={savingEdit}
          />

          {editingTx && (
            <ScrollView
              contentContainerStyle={styles.sheetScroll}
              showsVerticalScrollIndicator={false}>
              {/* Transaction summary */}
              <GroupedCard style={styles.sheetSummary}>
                <Text style={[styles.sheetTxTitle, { color: theme.label }]}>
                  {editingTx.description}
                </Text>
                <Text
                  style={[
                    styles.sheetTxAmount,
                    styles.tabular,
                    {
                      color:
                        editingTx.amountCents > 0
                          ? theme.positive
                          : theme.label,
                    },
                  ]}>
                  {formatZar(editingTx.amountCents, { showPlus: true })}
                </Text>
                <Text
                  style={[
                    styles.sheetTxOrig,
                    { color: theme.secondaryLabel },
                  ]}>
                  {editingTx.originalDescription}
                </Text>
              </GroupedCard>

              {/* Rule Creation Switch */}
              <GroupedCard>
                <View style={styles.switchRow}>
                  <View style={styles.flexOne}>
                    <Text style={[styles.rowTitle, { color: theme.label }]}>
                      Always apply to this merchant
                    </Text>
                    <Text
                      style={[
                        styles.footnote,
                        { color: theme.secondaryLabel },
                      ]}>
                      Updates unlocked matches and future imports
                    </Text>
                  </View>
                  <Switch
                    value={createRule}
                    onValueChange={setCreateRule}
                    trackColor={{
                      false: theme.surfaceSecondary,
                      true: theme.tint,
                    }}
                  />
                </View>

                {createRule && (
                  <>
                    <HairlineSeparator insetLeft={16} />
                    <View style={styles.patternRow}>
                      <Text
                        style={[
                          styles.footnote,
                          { color: theme.secondaryLabel },
                        ]}>
                        Match text
                      </Text>
                      <TextInput
                        value={rulePattern}
                        onChangeText={setRulePattern}
                        placeholder="Merchant keyword"
                        placeholderTextColor={theme.tertiaryLabel}
                        autoCapitalize="none"
                        style={[styles.patternInput, { color: theme.label }]}
                      />
                    </View>
                  </>
                )}
              </GroupedCard>

              {/* Native iOS Inset Grouped Category Selection List */}
              <GroupedCard>
                {categories.map((cat, idx) => {
                  const selected = pickedCatId === cat.id;
                  return (
                    <React.Fragment key={cat.id}>
                      {idx > 0 && <HairlineSeparator insetLeft={48} />}
                      <Pressable
                        onPress={() => {
                          hapticSelection();
                          setPickedCatId(cat.id);
                        }}
                        style={styles.catChoiceRow}>
                        <View
                          style={[
                            styles.txColorDot,
                            { backgroundColor: cat.colorHex },
                          ]}
                        />
                        <Text
                          style={[
                            styles.rowTitle,
                            styles.flexOne,
                            { color: theme.label },
                          ]}>
                          {cat.name}
                        </Text>
                        {selected && (
                          <SymbolView
                            name={{
                              ios: 'checkmark',
                              android: 'check',
                              web: 'check',
                            }}
                            tintColor={theme.tint}
                            size={16}
                          />
                        )}
                      </Pressable>
                    </React.Fragment>
                  );
                })}
              </GroupedCard>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  countText: {
    fontSize: 15,
    fontWeight: '500',
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  chipRow: {
    gap: 8,
    paddingRight: 8,
  },
  filterPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 30,
    gap: 6,
  },
  catPillText: {
    fontSize: 13,
    fontWeight: '500',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  errorWrap: {
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  errorText: {
    fontSize: 13,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 36,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  emptyBody: {
    fontSize: 15,
    textAlign: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 112,
  },
  rowFirst: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: 'hidden',
  },
  rowLast: {
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 62,
    gap: 12,
  },
  txIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txColorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  txMiddle: {
    flex: 1,
    gap: 2,
  },
  txDesc: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  txMeta: {
    fontSize: 13,
  },
  txRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txAmount: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  loadMoreBtn: {
    borderRadius: 14,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  loadMoreText: {
    fontSize: 15,
    fontWeight: '600',
  },
  sheetSafe: {
    flex: 1,
  },
  sheetScroll: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  sheetSummary: {
    padding: 16,
    gap: 4,
  },
  sheetTxTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  sheetTxAmount: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginVertical: 2,
  },
  sheetTxOrig: {
    fontSize: 13,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 56,
    gap: 12,
  },
  patternRow: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 4,
  },
  patternInput: {
    fontSize: 16,
    paddingVertical: 4,
  },
  catChoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 48,
    gap: 14,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '400',
  },
  footnote: {
    fontSize: 13,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
