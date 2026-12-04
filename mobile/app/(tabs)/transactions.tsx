import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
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
import type {
  CategoryDto,
  EntryType,
  TransactionDto,
} from '@/src/api/types';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { Colors } from '@/src/theme/colors';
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
  const { apiConfig, isHydrated, dataVersion, bumpDataVersion } = useAppConfig();

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [items, setItems] = useState<TransactionDto[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  );

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Recategorise Modal State
  const [editingTx, setEditingTx] = useState<TransactionDto | null>(null);
  const [pickedCatId, setPickedCatId] = useState<number | null>(null);
  const [createRule, setCreateRule] = useState(false);
  const [rulePattern, setRulePattern] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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
          search: submittedSearch,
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
    [
      apiConfig,
      isHydrated,
      quickFilter,
      selectedCategoryId,
      submittedSearch,
    ]
  );

  useEffect(() => {
    void fetchPage(0, 'replace');
  }, [fetchPage, dataVersion]);

  function openRecategorise(tx: TransactionDto) {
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
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topSection}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Activity</Text>
          <Text style={styles.countText}>{totalElements} transactions</Text>
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmitEditing={() => setSubmittedSearch(searchInput)}
            returnKeyType="search"
            placeholder="Search merchant or description..."
            placeholderTextColor={Colors.textSubtle}
            style={styles.searchInput}
          />
          {searchInput.length > 0 && (
            <Pressable
              onPress={() => {
                setSearchInput('');
                setSubmittedSearch('');
              }}
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>Clear</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setSubmittedSearch(searchInput)}
            style={styles.searchBtn}>
            <Text style={styles.searchBtnText}>Go</Text>
          </Pressable>
        </View>

        {/* Quick entry/status filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}>
          {QUICK_FILTERS.map((f) => {
            const active = quickFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setQuickFilter(f.key)}
                style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Category filter pills */}
        {categories.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setSelectedCategoryId(null)}
              style={[
                styles.catChip,
                selectedCategoryId === null && styles.catChipActive,
              ]}>
              <Text
                style={[
                  styles.catChipText,
                  selectedCategoryId === null && styles.catChipTextActive,
                ]}>
                All Categories
              </Text>
            </Pressable>
            {categories.map((c) => {
              const active = selectedCategoryId === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() =>
                    setSelectedCategoryId(active ? null : c.id)
                  }
                  style={[styles.catChip, active && styles.catChipActive]}>
                  <View
                    style={[styles.catDot, { backgroundColor: c.colorHex }]}
                  />
                  <Text
                    style={[
                      styles.catChipText,
                      active && styles.catChipTextActive,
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
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{error}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={Colors.emerald} size="large" />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchPage(0, 'refresh')}
              tintColor={Colors.emerald}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Text style={styles.emptyTitle}>No transactions found</Text>
              <Text style={styles.mutedText}>
                Import a Capitec CSV or clear your active filters.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openRecategorise(item)}
              style={({ pressed }) => [
                styles.txRow,
                pressed && styles.txRowPressed,
              ]}>
              <View
                style={[
                  styles.txDot,
                  { backgroundColor: item.category.colorHex || Colors.textMuted },
                ]}
              />
              <View style={styles.txMiddle}>
                <Text style={styles.txDesc} numberOfLines={1}>
                  {item.description}
                </Text>
                <View style={styles.txMetaRow}>
                  <Text style={styles.txMeta}>
                    {item.category.name} • {formatDateTime(item.transactionAt)}
                  </Text>
                </View>
                {(item.pending || item.recurring || item.categoryLocked) && (
                  <View style={styles.badgeRow}>
                    {item.pending && (
                      <Text style={[styles.microBadge, styles.badgePending]}>
                        PENDING
                      </Text>
                    )}
                    {item.recurring && (
                      <Text style={[styles.microBadge, styles.badgeRecurring]}>
                        RECURRING
                      </Text>
                    )}
                    {item.categoryLocked && (
                      <Text style={[styles.microBadge, styles.badgeLocked]}>
                        LOCKED
                      </Text>
                    )}
                  </View>
                )}
              </View>
              <Text
                style={[
                  styles.txAmount,
                  item.amountCents > 0
                    ? { color: Colors.emeraldLight }
                    : styles.txAmountOut,
                ]}>
                {formatZar(item.amountCents, { showPlus: true })}
              </Text>
            </Pressable>
          )}
          ListFooterComponent={
            page + 1 < totalPages ? (
              <Pressable
                onPress={() => fetchPage(page + 1, 'append')}
                disabled={loadingMore}
                style={styles.loadMoreBtn}>
                {loadingMore ? (
                  <ActivityIndicator color={Colors.emerald} />
                ) : (
                  <Text style={styles.loadMoreText}>
                    Load More ({items.length} of {totalElements})
                  </Text>
                )}
              </Pressable>
            ) : undefined
          }
        />
      )}

      {/* Recategorise Modal */}
      <Modal
        visible={editingTx !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingTx(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Recategorise Transaction</Text>
              <Pressable onPress={() => setEditingTx(null)}>
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>

            {editingTx && (
              <>
                <View style={styles.modalTxSummary}>
                  <Text style={styles.modalTxName}>{editingTx.description}</Text>
                  <Text style={styles.modalTxOrig} numberOfLines={2}>
                    {editingTx.originalDescription}
                  </Text>
                  <Text style={styles.modalTxAmount}>
                    {formatZar(editingTx.amountCents, { showPlus: true })} •{' '}
                    {formatDateTime(editingTx.transactionAt)}
                  </Text>
                </View>

                <Text style={styles.sectionLabel}>PICK CATEGORY</Text>
                <ScrollView
                  style={styles.catGridScroll}
                  contentContainerStyle={styles.catGrid}>
                  {categories.map((cat) => {
                    const selected = pickedCatId === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setPickedCatId(cat.id)}
                        style={[
                          styles.modalCatPill,
                          selected && styles.modalCatPillSelected,
                        ]}>
                        <View
                          style={[
                            styles.catDot,
                            { backgroundColor: cat.colorHex },
                          ]}
                        />
                        <Text
                          style={[
                            styles.modalCatText,
                            selected && styles.modalCatTextSelected,
                          ]}>
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.switchRow}>
                  <View style={styles.switchLabelCol}>
                    <Text style={styles.switchTitle}>
                      Always apply to this merchant
                    </Text>
                    <Text style={styles.switchSub}>
                      Saves a rule and updates unlocked matching transactions
                    </Text>
                  </View>
                  <Switch
                    value={createRule}
                    onValueChange={setCreateRule}
                    trackColor={{
                      false: Colors.borderStrong,
                      true: Colors.emerald,
                    }}
                    thumbColor={Colors.text}
                  />
                </View>

                {createRule && (
                  <TextInput
                    value={rulePattern}
                    onChangeText={setRulePattern}
                    placeholder="Merchant keyword (e.g. CHECKERS)"
                    placeholderTextColor={Colors.textSubtle}
                    autoCapitalize="none"
                    style={styles.patternInput}
                  />
                )}

                <Pressable
                  onPress={handleSaveRecategorise}
                  disabled={savingEdit}
                  style={styles.saveBtn}>
                  {savingEdit ? (
                    <ActivityIndicator color={Colors.emeraldBg} />
                  ) : (
                    <Text style={styles.saveBtnText}>Save Category</Text>
                  )}
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  title: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  countText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: Colors.card,
    color: Colors.text,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  clearBtn: {
    paddingHorizontal: 8,
  },
  clearBtnText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  searchBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchBtnText: {
    color: Colors.emeraldBg,
    fontSize: 13,
    fontWeight: '800',
  },
  chipRow: {
    gap: 8,
    paddingRight: 8,
  },
  chip: {
    backgroundColor: Colors.card,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
  },
  chipText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: Colors.emeraldLight,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.cardElevated,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  catChipActive: {
    borderColor: Colors.emerald,
    backgroundColor: Colors.emeraldBg,
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  catChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  catChipTextActive: {
    color: Colors.emeraldLight,
  },
  errorBanner: {
    backgroundColor: Colors.redBg,
    padding: 10,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
  },
  errorBannerText: {
    color: Colors.redLight,
    fontSize: 12,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 6,
  },
  emptyTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  mutedText: {
    color: Colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  listContent: {
    padding: 16,
    gap: 8,
    paddingBottom: 28,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  txRowPressed: {
    opacity: 0.8,
  },
  txDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  txMiddle: {
    flex: 1,
    gap: 2,
  },
  txDesc: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  txMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txMeta: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  microBadge: {
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    overflow: 'hidden',
  },
  badgePending: {
    backgroundColor: Colors.amberBg,
    color: Colors.amberLight,
  },
  badgeRecurring: {
    backgroundColor: Colors.violetBg,
    color: Colors.violetLight,
  },
  badgeLocked: {
    backgroundColor: Colors.cyanBg,
    color: Colors.cyanLight,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  txAmountOut: {
    color: Colors.text,
  },
  loadMoreBtn: {
    backgroundColor: Colors.card,
    borderColor: Colors.borderStrong,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  loadMoreText: {
    color: Colors.emeraldLight,
    fontSize: 13,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderTopWidth: 1,
    borderColor: Colors.borderStrong,
    gap: 12,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  modalClose: {
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  modalTxSummary: {
    backgroundColor: Colors.cardElevated,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 3,
  },
  modalTxName: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  modalTxOrig: {
    color: Colors.textSubtle,
    fontSize: 11,
  },
  modalTxAmount: {
    color: Colors.emeraldLight,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  sectionLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  catGridScroll: {
    maxHeight: 200,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modalCatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.cardElevated,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  modalCatPillSelected: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
  },
  modalCatText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  modalCatTextSelected: {
    color: Colors.emeraldLight,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLabelCol: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  switchSub: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  patternInput: {
    backgroundColor: Colors.cardElevated,
    color: Colors.text,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  saveBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    color: Colors.emeraldBg,
    fontSize: 15,
    fontWeight: '800',
  },
});
