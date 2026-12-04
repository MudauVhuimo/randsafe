import { SymbolView } from 'expo-symbols';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  aiOrganiseCategories,
  getSafeToSpend,
  listCategories,
  listTransactions,
  recategoriseTransaction,
} from '@/src/api/client';
import type {
  AiOrganiseResponse,
  CategoryDto,
  EntryType,
  TransactionDto,
  TransactionSort,
} from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  hapticSuccess,
  LiquidGlassSurface,
  SheetHeader,
} from '@/src/components/AppleUI';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  cycleDateBounds,
  formatCycleLabel,
  formatDateTime,
  formatDayHeading,
  formatZar,
  shiftCycleKey,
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

const SORT_OPTIONS: { value: TransactionSort; label: string }[] = [
  { value: 'date_desc', label: 'Newest first' },
  { value: 'date_asc', label: 'Oldest first' },
  { value: 'amount_asc', label: 'Largest spend' },
  { value: 'amount_desc', label: 'Largest income' },
];

interface DaySection {
  title: string;
  dateKey: string;
  data: TransactionDto[];
}

export default function ActivityScreen() {
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion, bumpDataVersion } =
    useAppConfig();

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [items, setItems] = useState<TransactionDto[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Month-by-month filter + sort state
  const [activeCycleKey, setActiveCycleKey] = useState<string | null>(null);
  const [defaultCycleKey, setDefaultCycleKey] = useState<string>('');
  const [sortBy, setSortBy] = useState<TransactionSort>('date_desc');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  );

  // Sheets
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [sortPickerOpen, setSortPickerOpen] = useState(false);
  const [aiOrganising, setAiOrganising] = useState(false);
  const [aiSummary, setAiSummary] = useState<AiOrganiseResponse | null>(null);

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

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!isHydrated) return;
    void listCategories(apiConfig)
      .then(setCategories)
      .catch(() => {});
    void getSafeToSpend(apiConfig)
      .then((d) => {
        setDefaultCycleKey(d.cycleKey);
      })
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

        const bounds = activeCycleKey ? cycleDateBounds(activeCycleKey) : null;

        const res = await listTransactions(apiConfig, {
          from: bounds?.from,
          to: bounds?.to,
          search: debouncedSearch,
          categoryId: selectedCategoryId,
          entryType,
          pendingOnly: quickFilter === 'PENDING',
          recurringOnly: quickFilter === 'RECURRING',
          sort: sortBy,
          page: targetPage,
          size: 40,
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
      activeCycleKey,
      quickFilter,
      selectedCategoryId,
      debouncedSearch,
      sortBy,
    ]
  );

  useEffect(() => {
    void fetchPage(0, 'replace');
  }, [fetchPage, dataVersion]);

  // Date-grouped sections (Apple Card style) when sorted by date; single clean group when sorted by amount
  const sections = useMemo<DaySection[]>(() => {
    if (sortBy === 'amount_asc' || sortBy === 'amount_desc') {
      if (items.length === 0) return [];
      return [
        {
          title:
            sortBy === 'amount_asc'
              ? 'Sorted by largest spend'
              : 'Sorted by largest income',
          dateKey: 'amount',
          data: items,
        },
      ];
    }
    const groups = new Map<string, TransactionDto[]>();
    for (const tx of items) {
      const key = tx.transactionAt.slice(0, 10);
      const list = groups.get(key);
      if (list) list.push(tx);
      else groups.set(key, [tx]);
    }
    return Array.from(groups.entries()).map(([dateKey, data]) => ({
      title: formatDayHeading(dateKey),
      dateKey,
      data,
    }));
  }, [items, sortBy]);

  const activeCategory = categories.find((c) => c.id === selectedCategoryId);
  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.value === sortBy)?.label ?? 'Sort';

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

  async function handleAiOrganise() {
    setAiOrganising(true);
    setError(null);
    try {
      const res = await aiOrganiseCategories(apiConfig);
      setAiSummary(res);
      hapticSuccess();
      bumpDataVersion();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to organise categories'
      );
    } finally {
      setAiOrganising(false);
    }
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.groupedBg }]}
      edges={['top']}>
      <View style={styles.topSection}>
        {/* Title + 1-Tap AI Organise Button */}
        <View style={styles.titleRow}>
          <Text style={[styles.largeTitle, { color: theme.label }]}>
            Activity
          </Text>
          <LiquidGlassSurface
            style={{ borderRadius: 999, overflow: 'hidden' }}
            fallbackBg={theme.tintSoft}>
            <Pressable
              onPress={handleAiOrganise}
              disabled={aiOrganising}
              style={({ pressed }) => [
                styles.aiPill,
                { opacity: pressed ? 0.75 : 1 },
              ]}>
              {aiOrganising ? (
                <ActivityIndicator size="small" color={theme.tint} />
              ) : (
                <>
                  <SymbolView
                    name={{
                      ios: 'sparkles',
                      android: 'auto_awesome',
                      web: 'auto_awesome',
                    }}
                    tintColor={theme.tint}
                    size={14}
                  />
                  <Text style={[styles.aiPillText, { color: theme.tint }]}>
                    AI Organise
                  </Text>
                </>
              )}
            </Pressable>
          </LiquidGlassSurface>
        </View>

        {/* Month-by-Month Cycle Switcher + Total Count */}
        <View style={styles.monthBar}>
          <View style={styles.monthControls}>
            <Pressable
              onPress={() => {
                hapticSelection();
                setActiveCycleKey(
                  activeCycleKey ? null : defaultCycleKey || '2026-11'
                );
              }}
              style={[
                styles.monthTogglePill,
                {
                  backgroundColor:
                    activeCycleKey === null ? theme.label : theme.surface,
                },
              ]}>
              <Text
                style={[
                  styles.monthToggleText,
                  {
                    color:
                      activeCycleKey === null
                        ? theme.isDark
                          ? '#000'
                          : '#FFF'
                        : theme.secondaryLabel,
                  },
                ]}>
                All months
              </Text>
            </Pressable>

            <View
              style={[
                styles.cycleStepper,
                {
                  backgroundColor:
                    activeCycleKey !== null ? theme.surface : theme.surfaceSecondary,
                },
              ]}>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  const base = activeCycleKey || defaultCycleKey || '2026-11';
                  setActiveCycleKey(
                    activeCycleKey ? shiftCycleKey(base, -1) : base
                  );
                }}
                hitSlop={8}
                style={styles.cycleStepBtn}>
                <SymbolView
                  name={{
                    ios: 'chevron.left',
                    android: 'chevron_left',
                    web: 'chevron_left',
                  }}
                  tintColor={theme.tint}
                  size={12}
                />
              </Pressable>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  if (!activeCycleKey) {
                    setActiveCycleKey(defaultCycleKey || '2026-11');
                  }
                }}>
                <Text
                  style={[
                    styles.cycleStepLabel,
                    {
                      color:
                        activeCycleKey !== null
                          ? theme.label
                          : theme.secondaryLabel,
                    },
                  ]}>
                  {activeCycleKey
                    ? formatCycleLabel(activeCycleKey)
                    : 'By month'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  const base = activeCycleKey || defaultCycleKey || '2026-11';
                  setActiveCycleKey(
                    activeCycleKey ? shiftCycleKey(base, 1) : base
                  );
                }}
                hitSlop={8}
                style={styles.cycleStepBtn}>
                <SymbolView
                  name={{
                    ios: 'chevron.right',
                    android: 'chevron_right',
                    web: 'chevron_right',
                  }}
                  tintColor={theme.tint}
                  size={12}
                />
              </Pressable>
            </View>
          </View>

          <Text
            style={[
              styles.countText,
              styles.tabular,
              { color: theme.tertiaryLabel },
            ]}>
            {totalElements.toLocaleString('en-US').replace(/,/g, ' ')}
          </Text>
        </View>

        {/* Native iOS Search Field */}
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

        {/* Single Sleek Filter & Sort Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}>
          <Pressable
            onPress={() => {
              hapticSelection();
              setSortPickerOpen(true);
            }}
            style={[styles.actionPill, { backgroundColor: theme.surface }]}>
            <SymbolView
              name={{
                ios: 'arrow.up.arrow.down',
                android: 'swap_vert',
                web: 'swap_vert',
              }}
              tintColor={theme.tint}
              size={13}
            />
            <Text style={[styles.filterPillText, { color: theme.label }]}>
              {activeSortLabel}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              hapticSelection();
              setCatPickerOpen(true);
            }}
            style={[
              styles.actionPill,
              {
                backgroundColor: activeCategory
                  ? theme.tintSoft
                  : theme.surface,
              },
            ]}>
            {activeCategory ? (
              <View
                style={[
                  styles.dot,
                  { backgroundColor: activeCategory.colorHex },
                ]}
              />
            ) : (
              <SymbolView
                name={{
                  ios: 'line.3.horizontal.decrease',
                  android: 'filter_list',
                  web: 'filter_list',
                }}
                tintColor={theme.secondaryLabel}
                size={13}
              />
            )}
            <Text
              style={[
                styles.filterPillText,
                {
                  color: activeCategory ? theme.tint : theme.secondaryLabel,
                },
              ]}>
              {activeCategory ? activeCategory.name : 'Category'}
            </Text>
          </Pressable>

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
                          ? '#000'
                          : '#FFF'
                        : theme.secondaryLabel,
                    },
                  ]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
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
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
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
              <Text
                style={[styles.emptyBody, { color: theme.secondaryLabel }]}>
                Switch months or clear your search filters.
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text style={[styles.dayHeader, { color: theme.secondaryLabel }]}>
              {section.title}
            </Text>
          )}
          renderItem={({ item, index, section }) => {
            const isFirst = index === 0;
            const isLast = index === section.data.length - 1;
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
                    pressed && { backgroundColor: theme.surfaceTertiary },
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
                      {sortBy.startsWith('amount')
                        ? formatDateTime(item.transactionAt)
                        : item.transactionAt.slice(11, 16)}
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

      {/* Sort Picker Sheet */}
      <Modal
        visible={sortPickerOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setSortPickerOpen(false)}>
        <SafeAreaView
          style={[styles.sheetSafe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="Sort by"
            onCancel={() => setSortPickerOpen(false)}
          />
          <View style={styles.sheetScroll}>
            <GroupedCard>
              {SORT_OPTIONS.map((opt, idx) => (
                <React.Fragment key={opt.value}>
                  {idx > 0 && <HairlineSeparator insetLeft={16} />}
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setSortBy(opt.value);
                      setSortPickerOpen(false);
                    }}
                    style={styles.catChoiceRow}>
                    <Text
                      style={[
                        styles.rowTitle,
                        styles.flexOne,
                        { color: theme.label },
                      ]}>
                      {opt.label}
                    </Text>
                    {sortBy === opt.value && (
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
              ))}
            </GroupedCard>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Category Filter Sheet */}
      <Modal
        visible={catPickerOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setCatPickerOpen(false)}>
        <SafeAreaView
          style={[styles.sheetSafe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="Filter category"
            onCancel={() => setCatPickerOpen(false)}
          />
          <ScrollView contentContainerStyle={styles.sheetScroll}>
            <GroupedCard>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setSelectedCategoryId(null);
                  setCatPickerOpen(false);
                }}
                style={styles.catChoiceRow}>
                <Text
                  style={[
                    styles.rowTitle,
                    styles.flexOne,
                    { color: theme.label },
                  ]}>
                  All categories
                </Text>
                {selectedCategoryId === null && (
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    tintColor={theme.tint}
                    size={16}
                  />
                )}
              </Pressable>
              {categories.map((cat) => (
                <React.Fragment key={cat.id}>
                  <HairlineSeparator insetLeft={48} />
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setSelectedCategoryId(cat.id);
                      setCatPickerOpen(false);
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
                    {selectedCategoryId === cat.id && (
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
              ))}
            </GroupedCard>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* AI Organise Summary Sheet */}
      <Modal
        visible={aiSummary !== null}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setAiSummary(null)}>
        <SafeAreaView
          style={[styles.sheetSafe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="AI Category Organiser"
            onCancel={() => setAiSummary(null)}
            onDone={() => setAiSummary(null)}
            doneLabel="Done"
          />
          {aiSummary && (
            <ScrollView contentContainerStyle={styles.sheetScroll}>
              <GroupedCard style={styles.sheetSummary}>
                <Text style={[styles.sheetTxTitle, { color: theme.label }]}>
                  Updated {aiSummary.transactionsUpdated} transactions
                </Text>
                <Text
                  style={[
                    styles.sheetTxOrig,
                    { color: theme.secondaryLabel },
                  ]}>
                  Reviewed {aiSummary.merchantsAnalysed} merchants · Created{' '}
                  {aiSummary.rulesCreated} reusable rules (
                  {aiSummary.provider === 'GEMINI_FREE_TIER'
                    ? aiSummary.modelName
                    : 'SA merchant rules'}
                  )
                </Text>
              </GroupedCard>

              {aiSummary.changes.length > 0 && (
                <GroupedCard>
                  {aiSummary.changes.map((c, idx) => (
                    <React.Fragment key={`${c.merchant}-${idx}`}>
                      {idx > 0 && <HairlineSeparator insetLeft={16} />}
                      <View style={styles.aiChangeRow}>
                        <Text
                          style={[styles.rowTitle, { color: theme.label }]}
                          numberOfLines={1}>
                          {c.merchant}
                        </Text>
                        <Text
                          style={[
                            styles.footnote,
                            { color: theme.secondaryLabel },
                          ]}>
                          Moved to {c.categoryName} ({c.matchingTransactions}x)
                        </Text>
                      </View>
                    </React.Fragment>
                  ))}
                </GroupedCard>
              )}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Recategorise PageSheet */}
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
    alignItems: 'center',
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  aiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 34,
    gap: 6,
  },
  aiPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthTogglePill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthToggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  cycleStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 4,
    height: 32,
    gap: 2,
  },
  cycleStepBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleStepLabel: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 4,
  },
  countText: {
    fontSize: 13,
    fontWeight: '500',
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 38,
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
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 32,
    gap: 6,
  },
  filterPill: {
    borderRadius: 999,
    paddingHorizontal: 13,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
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
    paddingBottom: 116,
  },
  dayHeader: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 6,
    paddingTop: 14,
    paddingBottom: 6,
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
    minHeight: 60,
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
    marginTop: 14,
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
    gap: 14,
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
  aiChangeRow: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 2,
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
