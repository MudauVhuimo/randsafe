import { useRouter } from 'expo-router';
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
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getSafeToSpend,
  listCategories,
  listTransactions,
} from '@/src/api/client';
import type {
  CategoryDto,
  EntryType,
  TransactionDto,
  TransactionSort,
} from '@/src/api/types';
import {
  GlassActionPill,
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  MonthCycleSwitcher,
  SectionHeader,
  SegmentedControl,
  SheetHeader,
} from '@/src/components/AppleUI';
import {
  CheckIcon,
  ChevronRightIcon,
  CloseCircleIcon,
  FilterIcon,
  SearchIcon,
} from '@/src/components/RandsafeIcons';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  cycleDateBounds,
  formatCycleLabel,
  formatDateTime,
  formatDayHeading,
  formatZar,
  shiftCycleKey,
} from '@/src/utils/format';

type TypeFilter = 'ALL' | 'EXPENSE' | 'INCOME' | 'PENDING' | 'RECURRING';
type RangeMode = 'CYCLE' | 'ALL_TIME';

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: 'ALL', label: 'All types' },
  { value: 'EXPENSE', label: 'Expenses' },
  { value: 'INCOME', label: 'Income' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'RECURRING', label: 'Subscriptions' },
];

const RANGE_OPTIONS: { value: RangeMode; label: string }[] = [
  { value: 'CYCLE', label: 'Selected month' },
  { value: 'ALL_TIME', label: 'All time' },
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

interface ActiveChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export default function ActivityScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion } = useAppConfig();

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [items, setItems] = useState<TransactionDto[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalAmountCents, setTotalAmountCents] = useState<number | null>(null);

  // Month & Cycle State (defaults to current payday cycle once hydrated)
  const [defaultCycleKey, setDefaultCycleKey] = useState<string | null>(null);
  const [activeCycleKey, setActiveCycleKey] = useState<string | null>(null);
  const [rangeMode, setRangeMode] = useState<RangeMode>('CYCLE');
  const [cycleReady, setCycleReady] = useState(false);

  // Active Filter & Sort State
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState<TransactionSort>('date_desc');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  );

  // Structured Filters & Sort Sheet Draft State
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [draftRange, setDraftRange] = useState<RangeMode>('CYCLE');
  const [draftSort, setDraftSort] = useState<TransactionSort>('date_desc');
  const [draftType, setDraftType] = useState<TypeFilter>('ALL');
  const [draftCategoryId, setDraftCategoryId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 260);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!isHydrated) return;
    let mounted = true;
    void listCategories(apiConfig)
      .then((cats) => {
        if (mounted) setCategories(cats);
      })
      .catch(() => {});

    void getSafeToSpend(apiConfig)
      .then((d) => {
        if (!mounted) return;
        setDefaultCycleKey(d.cycleKey);
        setActiveCycleKey((prev) => prev ?? d.cycleKey);
        setCycleReady(true);
      })
      .catch(() => {
        if (mounted) setCycleReady(true);
      });

    return () => {
      mounted = false;
    };
  }, [apiConfig, isHydrated, dataVersion]);

  const effectiveCycleKey =
    rangeMode === 'CYCLE' ? activeCycleKey ?? defaultCycleKey : null;

  const fetchPage = useCallback(
    async (targetPage: number, mode: 'replace' | 'append' | 'refresh') => {
      if (!isHydrated || !cycleReady) return;
      if (mode === 'replace') setLoading(true);
      if (mode === 'append') setLoadingMore(true);
      if (mode === 'refresh') setRefreshing(true);
      setError(null);

      try {
        const entryType: EntryType | null =
          typeFilter === 'EXPENSE'
            ? 'EXPENSE'
            : typeFilter === 'INCOME'
              ? 'INCOME'
              : null;

        const bounds = effectiveCycleKey
          ? cycleDateBounds(effectiveCycleKey)
          : null;

        const res = await listTransactions(apiConfig, {
          from: bounds?.from,
          to: bounds?.to,
          search: debouncedSearch,
          categoryId: selectedCategoryId,
          entryType,
          pendingOnly: typeFilter === 'PENDING',
          recurringOnly: typeFilter === 'RECURRING',
          sort: sortBy,
          page: targetPage,
          size: 40,
        });

        setPage(res.page);
        setTotalPages(res.totalPages);
        setTotalElements(res.totalElements);
        setTotalAmountCents(res.totalAmountCents ?? null);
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
      cycleReady,
      debouncedSearch,
      effectiveCycleKey,
      isHydrated,
      selectedCategoryId,
      sortBy,
      typeFilter,
    ]
  );

  useEffect(() => {
    void fetchPage(0, 'replace');
  }, [fetchPage, dataVersion]);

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

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId]
  );

  const activeChips = useMemo<ActiveChip[]>(() => {
    const chips: ActiveChip[] = [];
    if (rangeMode === 'ALL_TIME') {
      chips.push({
        key: 'range',
        label: 'All time',
        onRemove: () => {
          hapticSelection();
          setRangeMode('CYCLE');
        },
      });
    }
    if (typeFilter !== 'ALL') {
      const label =
        TYPE_OPTIONS.find((t) => t.value === typeFilter)?.label ?? typeFilter;
      chips.push({
        key: 'type',
        label,
        onRemove: () => {
          hapticSelection();
          setTypeFilter('ALL');
        },
      });
    }
    if (activeCategory) {
      chips.push({
        key: 'category',
        label: activeCategory.name,
        onRemove: () => {
          hapticSelection();
          setSelectedCategoryId(null);
        },
      });
    }
    if (sortBy !== 'date_desc') {
      const label =
        SORT_OPTIONS.find((s) => s.value === sortBy)?.label ?? sortBy;
      chips.push({
        key: 'sort',
        label,
        onRemove: () => {
          hapticSelection();
          setSortBy('date_desc');
        },
      });
    }
    return chips;
  }, [activeCategory, rangeMode, sortBy, typeFilter]);

  function openFiltersSheet() {
    setDraftRange(rangeMode);
    setDraftSort(sortBy);
    setDraftType(typeFilter);
    setDraftCategoryId(selectedCategoryId);
    setFilterSheetOpen(true);
  }

  function applyFiltersSheet() {
    hapticSelection();
    setRangeMode(draftRange);
    setSortBy(draftSort);
    setTypeFilter(draftType);
    setSelectedCategoryId(draftCategoryId);
    setFilterSheetOpen(false);
  }

  function clearAllFilters() {
    hapticSelection();
    setRangeMode('CYCLE');
    setSortBy('date_desc');
    setTypeFilter('ALL');
    setSelectedCategoryId(null);
    setSearchInput('');
    setDebouncedSearch('');
  }

  const draftHasFilters =
    draftRange !== 'CYCLE' ||
    draftSort !== 'date_desc' ||
    draftType !== 'ALL' ||
    draftCategoryId !== null;

  function handleStepMonth(delta: number) {
    const base = activeCycleKey ?? defaultCycleKey ?? '2026-11';
    if (rangeMode === 'ALL_TIME') {
      setRangeMode('CYCLE');
      setActiveCycleKey(base);
    } else {
      setActiveCycleKey(shiftCycleKey(base, delta));
    }
  }

  function openTransactionDetail(tx: TransactionDto) {
    hapticSelection();
    router.push({
      pathname: '/transaction/[id]',
      params: { id: tx.id },
    });
  }

  const monthLabel =
    rangeMode === 'ALL_TIME'
      ? 'All time'
      : effectiveCycleKey
        ? formatCycleLabel(effectiveCycleKey)
        : 'Current';

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.groupedBg }]}
      edges={['top']}>
      <View style={styles.topSection}>
        {/* Consistent Header Row: Bold Title + White-on-Liquid-Glass Month Switcher */}
        <View style={styles.headerRow}>
          <Text style={[styles.largeTitle, { color: theme.label }]}>
            Activity
          </Text>
          <MonthCycleSwitcher
            label={monthLabel}
            onPrev={() => handleStepMonth(-1)}
            onNext={() => handleStepMonth(1)}
            onLabelPress={() => {
              if (rangeMode === 'ALL_TIME') {
                setRangeMode('CYCLE');
                if (defaultCycleKey) setActiveCycleKey(defaultCycleKey);
              } else if (
                defaultCycleKey &&
                activeCycleKey &&
                activeCycleKey !== defaultCycleKey
              ) {
                setActiveCycleKey(defaultCycleKey);
              } else {
                setRangeMode('ALL_TIME');
              }
            }}
          />
        </View>

        {/* Clean Single Row: iOS Search Field + White-on-Liquid-Glass Filter Pill */}
        <View style={styles.searchToolbar}>
          <View
            style={[
              styles.searchField,
              { backgroundColor: theme.surfaceSecondary },
            ]}>
            <SearchIcon size={15} color={theme.tertiaryLabel} />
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
                <CloseCircleIcon size={16} color={theme.tertiaryLabel} />
              </Pressable>
            )}
          </View>

          <GlassActionPill
            icon={<FilterIcon size={14} color={theme.glassContent} />}
            label="Filter"
            badgeCount={activeChips.length}
            onPress={openFiltersSheet}
          />
        </View>

        {/* Conditional Removable Active-Filter Chips (only rendered when filters are active) */}
        {activeChips.length > 0 && (
          <View style={styles.activeChipsBar}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.activeChipsScroll}>
              {activeChips.map((chip) => (
                <Pressable
                  key={chip.key}
                  onPress={chip.onRemove}
                  style={({ pressed }) => [
                    styles.activeChip,
                    {
                      backgroundColor: theme.tintSoft,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}>
                  <Text style={[styles.activeChipText, { color: theme.tint }]}>
                    {chip.label}
                  </Text>
                  <Text style={[styles.activeChipX, { color: theme.tint }]}>
                    ×
                  </Text>
                </Pressable>
              ))}
              <Pressable
                onPress={clearAllFilters}
                hitSlop={8}
                style={styles.clearBtn}>
                <Text
                  style={[styles.clearText, { color: theme.secondaryLabel }]}>
                  Clear
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        )}

        {/* Quiet Meta Strip: Exact Item Count & Filtered Net Total */}
        <View style={styles.metaStrip}>
          <Text
            style={[
              styles.metaText,
              styles.tabular,
              { color: theme.secondaryLabel },
            ]}>
            {totalElements.toLocaleString('en-US').replace(/,/g, ' ')}{' '}
            {totalElements === 1 ? 'transaction' : 'transactions'}
          </Text>
          {totalAmountCents != null && totalElements > 0 && (
            <Text
              style={[
                styles.metaText,
                styles.tabular,
                { color: theme.secondaryLabel },
              ]}>
              Net {formatZar(totalAmountCents, { showPlus: true, wholeRands: true })}
            </Text>
          )}
        </View>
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
                Try switching months or clearing your active filters.
              </Text>
              {(activeChips.length > 0 || searchInput.length > 0) && (
                <Pressable
                  onPress={clearAllFilters}
                  style={[
                    styles.resetEmptyBtn,
                    { backgroundColor: theme.tintSoft },
                  ]}>
                  <Text style={[styles.resetEmptyText, { color: theme.tint }]}>
                    Reset filters
                  </Text>
                </Pressable>
              )}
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
                ? 'Subscription'
                : null;
            const cleanTitle = item.displayName || item.description;

            return (
              <View
                style={[
                  { backgroundColor: theme.surface },
                  isFirst && styles.rowFirst,
                  isLast && styles.rowLast,
                ]}>
                {index > 0 && <HairlineSeparator insetLeft={34} />}
                <Pressable
                  onPress={() => openTransactionDetail(item)}
                  style={({ pressed }) => [
                    styles.txRow,
                    pressed && { backgroundColor: theme.surfaceTertiary },
                  ]}>
                  <View
                    style={[
                      styles.categoryDot,
                      { backgroundColor: item.category.colorHex },
                    ]}
                  />

                  <View style={styles.txMiddle}>
                    <Text
                      style={[styles.txDesc, { color: theme.label }]}
                      numberOfLines={1}>
                      {cleanTitle}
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
                              : theme.tint,
                          }}>
                          {' '}
                          · {statusText}
                        </Text>
                      ) : null}
                    </Text>
                  </View>

                  <View style={styles.amountTrailing}>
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
                    <ChevronRightIcon size={11} color={theme.tertiaryLabel} />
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

      {/* Structured Filters & Sort Sheet */}
      <Modal
        visible={filterSheetOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setFilterSheetOpen(false)}>
        <SafeAreaView
          style={[styles.sheetSafe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="Filters & Sort"
            onCancel={
              draftHasFilters
                ? () => {
                    hapticSelection();
                    setDraftRange('CYCLE');
                    setDraftSort('date_desc');
                    setDraftType('ALL');
                    setDraftCategoryId(null);
                  }
                : () => setFilterSheetOpen(false)
            }
            cancelLabel={draftHasFilters ? 'Reset' : 'Close'}
            onDone={applyFiltersSheet}
            doneLabel="Apply"
          />

          <ScrollView
            contentContainerStyle={styles.sheetScroll}
            showsVerticalScrollIndicator={false}>
            <SectionHeader title="Time range" compact />
            <GroupedCard style={styles.segmentCard}>
              <SegmentedControl
                options={RANGE_OPTIONS}
                value={draftRange}
                onChange={setDraftRange}
              />
            </GroupedCard>

            <SectionHeader title="Sort by" compact />
            <GroupedCard>
              {SORT_OPTIONS.map((opt, idx) => (
                <React.Fragment key={opt.value}>
                  {idx > 0 && <HairlineSeparator insetLeft={16} />}
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setDraftSort(opt.value);
                    }}
                    style={styles.choiceRow}>
                    <Text
                      style={[
                        styles.rowTitle,
                        styles.flexOne,
                        { color: theme.label },
                      ]}>
                      {opt.label}
                    </Text>
                    {draftSort === opt.value && (
                      <CheckIcon size={16} color={theme.tint} />
                    )}
                  </Pressable>
                </React.Fragment>
              ))}
            </GroupedCard>

            <SectionHeader title="Type" compact />
            <GroupedCard>
              {TYPE_OPTIONS.map((opt, idx) => (
                <React.Fragment key={opt.value}>
                  {idx > 0 && <HairlineSeparator insetLeft={16} />}
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setDraftType(opt.value);
                    }}
                    style={styles.choiceRow}>
                    <Text
                      style={[
                        styles.rowTitle,
                        styles.flexOne,
                        { color: theme.label },
                      ]}>
                      {opt.label}
                    </Text>
                    {draftType === opt.value && (
                      <CheckIcon size={16} color={theme.tint} />
                    )}
                  </Pressable>
                </React.Fragment>
              ))}
            </GroupedCard>

            <SectionHeader title="Category" compact />
            <GroupedCard>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setDraftCategoryId(null);
                }}
                style={styles.choiceRow}>
                <Text
                  style={[
                    styles.rowTitle,
                    styles.flexOne,
                    { color: theme.label },
                  ]}>
                  All categories
                </Text>
                {draftCategoryId === null && (
                  <CheckIcon size={16} color={theme.tint} />
                )}
              </Pressable>
              {categories.map((cat) => (
                <React.Fragment key={cat.id}>
                  <HairlineSeparator insetLeft={34} />
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setDraftCategoryId(cat.id);
                    }}
                    style={styles.choiceRow}>
                    <View
                      style={[
                        styles.categoryDot,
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
                    {draftCategoryId === cat.id && (
                      <CheckIcon size={16} color={theme.tint} />
                    )}
                  </Pressable>
                </React.Fragment>
              ))}
            </GroupedCard>
          </ScrollView>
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
    paddingTop: 10,
    paddingBottom: 6,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  largeTitle: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  searchToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 38,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  activeChipsBar: {
    marginTop: -2,
  },
  activeChipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 28,
    borderRadius: 999,
    paddingHorizontal: 10,
    gap: 5,
  },
  activeChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  activeChipX: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 16,
  },
  clearBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  clearText: {
    fontSize: 12,
    fontWeight: '600',
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '500',
  },
  errorWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  errorText: {
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 116,
  },
  dayHeader: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 14,
    marginBottom: 6,
    paddingHorizontal: 14,
  },
  rowFirst: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  rowLast: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 58,
    gap: 12,
  },
  categoryDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  txMiddle: {
    flex: 1,
    gap: 2,
  },
  txDesc: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  txMeta: {
    fontSize: 13,
  },
  amountTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  loadMoreBtn: {
    marginTop: 14,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    fontSize: 15,
    fontWeight: '600',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  emptyBody: {
    fontSize: 14,
    textAlign: 'center',
  },
  resetEmptyBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  resetEmptyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sheetSafe: {
    flex: 1,
  },
  sheetScroll: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  segmentCard: {
    padding: 10,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 48,
    gap: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
