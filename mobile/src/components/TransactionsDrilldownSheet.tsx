import { SymbolView } from 'expo-symbols';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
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
  type TransactionSearchParams,
} from '@/src/api/client';
import type { CategoryDto, TransactionDto } from '@/src/api/types';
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

export interface DrilldownQuery {
  title: string;
  subtitle?: string;
  params: TransactionSearchParams;
}

export function TransactionsDrilldownSheet({
  query,
  onClose,
}: {
  query: DrilldownQuery | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { apiConfig, bumpDataVersion } = useAppConfig();

  const [items, setItems] = useState<TransactionDto[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [loading, setLoading] = useState(false);

  // Inline recategorise sub-view inside the sheet
  const [editingTx, setEditingTx] = useState<TransactionDto | null>(null);
  const [pickedCatId, setPickedCatId] = useState<number | null>(null);
  const [createRule, setCreateRule] = useState(false);
  const [rulePattern, setRulePattern] = useState('');
  const [saving, setSaving] = useState(false);

  const loadItems = useCallback(async () => {
    if (!query) return;
    setLoading(true);
    try {
      const [res, cats] = await Promise.all([
        listTransactions(apiConfig, { ...query.params, page: 0, size: 80 }),
        listCategories(apiConfig).catch(() => [] as CategoryDto[]),
      ]);
      setItems(res.items);
      setTotalElements(res.totalElements);
      if (cats.length > 0) setCategories(cats);
    } finally {
      setLoading(false);
    }
  }, [apiConfig, query]);

  useEffect(() => {
    setEditingTx(null);
    if (query) {
      void loadItems();
    }
  }, [query, loadItems]);

  const totalSignedCents = items.reduce((acc, t) => acc + t.amountCents, 0);

  async function handleSaveRecategorise() {
    if (!editingTx || pickedCatId == null) return;
    setSaving(true);
    try {
      await recategoriseTransaction(apiConfig, editingTx.id, {
        categoryId: pickedCatId,
        createRule,
        rulePattern: createRule ? rulePattern.trim() : null,
      });
      setEditingTx(null);
      hapticSuccess();
      bumpDataVersion();
      await loadItems();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={query !== null}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safe, { backgroundColor: theme.groupedBg }]}
        edges={['top', 'bottom']}>
        {editingTx ? (
          <>
            <SheetHeader
              title="Recategorise"
              onCancel={() => setEditingTx(null)}
              onDone={handleSaveRecategorise}
              saving={saving}
            />
            <ScrollView contentContainerStyle={styles.scroll}>
              <GroupedCard style={styles.summaryCard}>
                <Text style={[styles.txTitle, { color: theme.label }]}>
                  {editingTx.description}
                </Text>
                <Text
                  style={[
                    styles.summaryTotal,
                    styles.tabular,
                    { color: theme.label },
                  ]}>
                  {formatZar(editingTx.amountCents, { showPlus: true })}
                </Text>
                <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  {editingTx.originalDescription}
                </Text>
              </GroupedCard>

              <GroupedCard>
                <View style={styles.switchRow}>
                  <View style={styles.flexOne}>
                    <Text style={[styles.txTitle, { color: theme.label }]}>
                      Always apply to this merchant
                    </Text>
                    <Text
                      style={[styles.footnote, { color: theme.secondaryLabel }]}>
                      Applies to matching unlocked transactions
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
                    <View style={styles.patternBox}>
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
                {categories.map((cat, idx) => (
                  <React.Fragment key={cat.id}>
                    {idx > 0 && <HairlineSeparator insetLeft={44} />}
                    <Pressable
                      onPress={() => {
                        hapticSelection();
                        setPickedCatId(cat.id);
                      }}
                      style={styles.catRow}>
                      <View
                        style={[styles.dot, { backgroundColor: cat.colorHex }]}
                      />
                      <Text
                        style={[
                          styles.txTitle,
                          styles.flexOne,
                          { color: theme.label },
                        ]}>
                        {cat.name}
                      </Text>
                      {pickedCatId === cat.id && (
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
          </>
        ) : (
          <>
            <SheetHeader
              title={query?.title ?? 'Transactions'}
              onCancel={onClose}
              onDone={onClose}
              doneLabel="Done"
            />
            <ScrollView
              contentContainerStyle={styles.scroll}
              showsVerticalScrollIndicator={false}>
              <GroupedCard style={styles.summaryCard}>
                {query?.subtitle ? (
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    {query.subtitle}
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
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  {totalElements}{' '}
                  {totalElements === 1 ? 'transaction' : 'transactions'} · Tap
                  any row to recategorise
                </Text>
              </GroupedCard>

              {loading ? (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator color={theme.tint} />
                </View>
              ) : items.length === 0 ? (
                <GroupedCard style={styles.summaryCard}>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    No matching transactions found.
                  </Text>
                </GroupedCard>
              ) : (
                <GroupedCard>
                  {items.map((tx, idx) => (
                    <React.Fragment key={tx.id}>
                      {idx > 0 && <HairlineSeparator insetLeft={48} />}
                      <Pressable
                        onPress={() => {
                          hapticSelection();
                          setEditingTx(tx);
                          setPickedCatId(tx.category.id);
                          setCreateRule(false);
                          setRulePattern(suggestRulePattern(tx.description));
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
                            {tx.description}
                          </Text>
                          <Text
                            style={[
                              styles.footnote,
                              { color: theme.secondaryLabel },
                            ]}
                            numberOfLines={1}>
                            {tx.category.name} ·{' '}
                            {formatDateTime(tx.transactionAt)}
                          </Text>
                        </View>
                        <View style={styles.txRight}>
                          <Text
                            style={[
                              styles.txAmount,
                              styles.tabular,
                              {
                                color:
                                  tx.amountCents > 0
                                    ? theme.positive
                                    : theme.label,
                              },
                            ]}>
                            {formatZar(tx.amountCents, { showPlus: true })}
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
                    </React.Fragment>
                  ))}
                </GroupedCard>
              )}
            </ScrollView>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 40,
  },
  summaryCard: {
    padding: 18,
    gap: 4,
  },
  summaryTotal: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.9,
  },
  loadingWrap: {
    padding: 28,
    alignItems: 'center',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 58,
    gap: 12,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  txTitle: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  txRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  patternBox: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  patternInput: {
    fontSize: 16,
    paddingVertical: 4,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 48,
    gap: 12,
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
