import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  getTransactionById,
  listCategories,
  recategoriseTransaction,
  updateIncomeBucket,
} from '@/src/api/client';
import type {
  CategoryDto,
  IncomeBucket,
  SpendingGroup,
  TransactionDto,
} from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  hapticSuccess,
  SectionFooter,
  SectionHeader,
  SegmentedControl,
} from '@/src/components/AppleUI';
import { CheckIcon, EditPencilIcon } from '@/src/components/RandsafeIcons';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  formatDateTime,
  formatZar,
  suggestRulePattern,
} from '@/src/utils/format';

const INCOME_BUCKET_OPTIONS: { value: IncomeBucket; label: string }[] = [
  { value: 'ALLOWANCE', label: 'Allowance' },
  { value: 'EXTRA', label: 'Extra' },
  { value: 'EXCLUDED', label: 'Exclude' },
];

function describeGroup(group: SpendingGroup): string {
  switch (group) {
    case 'ESSENTIAL':
      return 'Fixed essential · counts in budget';
    case 'WANT':
      return 'Flexible spend · counts in budget';
    case 'FEE':
      return 'Bank fee · counts in budget';
    case 'INCOME':
      return 'Base allowance · sets monthly budget';
    case 'EXTRA_INCOME':
      return 'Extra money · adds 100% to spendable budget';
    case 'SAVINGS_TRANSFER':
      return 'Savings transfer · tracked separately';
    case 'PASS_THROUGH':
      return 'Transfer / Pass-through · excluded from budget';
  }
}

export default function TransactionDetailScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { apiConfig, isHydrated, bumpDataVersion } = useAppConfig();

  const [tx, setTx] = useState<TransactionDto | null>(null);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pickedCatId, setPickedCatId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [createRule, setCreateRule] = useState(false);
  const [rulePattern, setRulePattern] = useState('');

  const loadDetail = useCallback(async () => {
    if (!isHydrated || !id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, cats] = await Promise.all([
        getTransactionById(apiConfig, id),
        listCategories(apiConfig),
      ]);
      setTx(detail);
      setCategories(cats);
      setPickedCatId(detail.category.id);
      setNameDraft(detail.displayName || detail.description);
      setRulePattern(suggestRulePattern(detail.description));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load transaction'
      );
    } finally {
      setLoading(false);
    }
  }, [apiConfig, id, isHydrated]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const currentName = tx ? tx.displayName || tx.description : '';
  const nameChanged =
    editingName &&
    nameDraft.trim().length > 0 &&
    nameDraft.trim() !== currentName;
  const needsExplicitSave = createRule || nameChanged;

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === pickedCatId) ?? tx?.category ?? null,
    [categories, pickedCatId, tx]
  );

  async function handleSaveExplicit() {
    if (!tx || pickedCatId == null) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await recategoriseTransaction(apiConfig, tx.id, {
        categoryId: pickedCatId,
        createRule,
        rulePattern: createRule ? rulePattern.trim() : null,
        displayName: nameChanged ? nameDraft.trim() : null,
      });
      setTx(updated);
      setPickedCatId(updated.category.id);
      setNameDraft(updated.displayName || updated.description);
      setEditingName(false);
      setCreateRule(false);
      hapticSuccess();
      bumpDataVersion();
      setStatusMessage(createRule ? 'Saved & rule applied' : 'Saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes');
    } finally {
      setSaving(false);
    }
  }

  async function handlePickCategory(cat: CategoryDto) {
    if (!tx) return;
    hapticSelection();
    setPickedCatId(cat.id);
    setError(null);
    setStatusMessage(null);

    // If user is building a rule or renaming, wait for explicit Save in header
    if (createRule || nameChanged) {
      return;
    }
    if (cat.id === tx.category.id) {
      return;
    }

    // Instant auto-save on category tap (zero Cancel/Done friction)
    const previous = tx;
    setTx({ ...tx, category: cat });
    setSaving(true);
    try {
      const updated = await recategoriseTransaction(apiConfig, tx.id, {
        categoryId: cat.id,
        createRule: false,
        rulePattern: null,
      });
      setTx(updated);
      hapticSuccess();
      bumpDataVersion();
      setStatusMessage(`Moved to ${cat.name}`);
    } catch (err) {
      setTx(previous);
      setPickedCatId(previous.category.id);
      setError(err instanceof Error ? err.message : 'Unable to update category');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickIncomeBucket(nextBucket: IncomeBucket) {
    if (!tx) return;
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const updated = await updateIncomeBucket(apiConfig, tx.id, nextBucket);
      setTx(updated);
      setPickedCatId(updated.category.id);
      hapticSuccess();
      bumpDataVersion();
      setStatusMessage(
        nextBucket === 'ALLOWANCE'
          ? 'Counted as Allowance'
          : nextBucket === 'EXTRA'
            ? 'Counted as Extra money'
            : 'Excluded from budget'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update deposit');
    } finally {
      setSaving(false);
    }
  }

  const currentIncomeBucket: IncomeBucket | null = useMemo(() => {
    if (!tx || tx.entryType !== 'INCOME') return null;
    if (tx.category.slug === 'income-allowance') return 'ALLOWANCE';
    if (tx.category.slug === 'extra-money') return 'EXTRA';
    return 'EXCLUDED';
  }, [tx]);

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Transaction',
          headerRight: needsExplicitSave
            ? () => (
                <Pressable
                  onPress={() => void handleSaveExplicit()}
                  disabled={saving}
                  hitSlop={10}
                  style={styles.headerSaveBtn}>
                  {saving ? (
                    <ActivityIndicator size="small" color={theme.tint} />
                  ) : (
                    <Text style={[styles.headerSaveText, { color: theme.tint }]}>
                      Save
                    </Text>
                  )}
                </Pressable>
              )
            : undefined,
        }}
      />

      <ScrollView
        style={[styles.screen, { backgroundColor: theme.groupedBg }]}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.tint} />
          </View>
        ) : !tx ? (
          <GroupedCard style={styles.summaryCard}>
            <Text style={[styles.footnote, { color: theme.destructive }]}>
              {error ?? 'Transaction not found.'}
            </Text>
          </GroupedCard>
        ) : (
          <>
            {/* Summary & Clean / Raw Name Card */}
            <GroupedCard style={styles.summaryCard}>
              {editingName ? (
                <View style={styles.renameRow}>
                  <TextInput
                    value={nameDraft}
                    onChangeText={setNameDraft}
                    autoFocus
                    placeholder="Display name"
                    placeholderTextColor={theme.tertiaryLabel}
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      if (nameChanged) void handleSaveExplicit();
                      else setEditingName(false);
                    }}
                    style={[
                      styles.renameInput,
                      {
                        color: theme.label,
                        borderBottomColor: theme.tint,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => {
                      setNameDraft(currentName);
                      setEditingName(false);
                    }}
                    hitSlop={8}>
                    <Text
                      style={[
                        styles.footnote,
                        { color: theme.secondaryLabel, fontWeight: '600' },
                      ]}>
                      Cancel
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.titleHeaderRow}>
                  <Text
                    style={[
                      styles.txTitleLarge,
                      styles.flexOne,
                      { color: theme.label },
                    ]}>
                    {currentName}
                  </Text>
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setNameDraft(currentName);
                      setEditingName(true);
                    }}
                    hitSlop={10}
                    style={styles.renameBtn}>
                    <EditPencilIcon size={15} color={theme.tint} />
                  </Pressable>
                </View>
              )}

              <Text
                style={[
                  styles.amountHero,
                  styles.tabular,
                  {
                    color: tx.amountCents > 0 ? theme.positive : theme.label,
                  },
                ]}>
                {formatZar(tx.amountCents, { showPlus: true })}
              </Text>

              {selectedCategory && (
                <Text style={[styles.budgetImpact, { color: theme.tint }]}>
                  {describeGroup(selectedCategory.spendingGroup)}
                </Text>
              )}

              <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
                {formatDateTime(tx.transactionAt)}
                {tx.pending ? ' · Pending hold' : ''}
                {tx.recurring ? ' · Recurring subscription' : ''}
              </Text>

              {statusMessage && (
                <Text
                  style={[
                    styles.statusNote,
                    { color: theme.positive },
                  ]}>
                  {statusMessage}
                </Text>
              )}

              {error && (
                <Text
                  style={[
                    styles.statusNote,
                    { color: theme.destructive },
                  ]}>
                  {error}
                </Text>
              )}

              <View
                style={[
                  styles.rawBox,
                  { borderTopColor: theme.separator },
                ]}>
                <Text
                  style={[styles.rawLabel, { color: theme.tertiaryLabel }]}>
                  Original bank statement
                </Text>
                <Text
                  selectable
                  style={[styles.rawText, { color: theme.secondaryLabel }]}>
                  {tx.description}
                  {tx.originalDescription &&
                  tx.originalDescription !== tx.description
                    ? `\n${tx.originalDescription}`
                    : ''}
                </Text>
              </View>
            </GroupedCard>

            {/* Quick 3-Way Money In Classification for Deposits */}
            {currentIncomeBucket && (
              <>
                <SectionHeader title="How this deposit counts" compact />
                <GroupedCard style={styles.bucketCard}>
                  <SegmentedControl
                    options={INCOME_BUCKET_OPTIONS}
                    value={currentIncomeBucket}
                    onChange={(next) => void handleQuickIncomeBucket(next)}
                  />
                </GroupedCard>
                <SectionFooter text="Allowance sets your base monthly budget & savings goal. Extra adds 100% spendable cash. Exclude ignores refunds or friend pass-throughs." />
              </>
            )}

            {/* Always Apply Rule Toggle */}
            <SectionHeader title="Merchant automation" compact />
            <GroupedCard>
              <View style={styles.switchRow}>
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    Always apply to this merchant
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    Creates a rule for matching unlocked transactions
                  </Text>
                </View>
                <Switch
                  value={createRule}
                  onValueChange={(v) => {
                    hapticSelection();
                    setCreateRule(v);
                  }}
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

            {/* Category Picker — Instant Auto-Save */}
            <SectionHeader title="Category" compact />
            <GroupedCard>
              {categories.map((cat, idx) => (
                <React.Fragment key={cat.id}>
                  {idx > 0 && <HairlineSeparator insetLeft={34} />}
                  <Pressable
                    onPress={() => void handlePickCategory(cat)}
                    style={({ pressed }) => [
                      styles.catRow,
                      pressed && { backgroundColor: theme.surfaceTertiary },
                    ]}>
                    <View
                      style={[styles.dot, { backgroundColor: cat.colorHex }]}
                    />
                    <Text
                      style={[
                        styles.rowTitle,
                        styles.flexOne,
                        { color: theme.label },
                      ]}>
                      {cat.name}
                    </Text>
                    {pickedCatId === cat.id && (
                      <CheckIcon size={16} color={theme.tint} />
                    )}
                  </Pressable>
                </React.Fragment>
              ))}
            </GroupedCard>
            <SectionFooter text="Tap any category to update immediately. Turn on the merchant toggle above if you want to save a permanent rule." />
          </>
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
    gap: 8,
  },
  center: {
    padding: 36,
    alignItems: 'center',
  },
  headerSaveBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  headerSaveText: {
    fontSize: 17,
    fontWeight: '600',
  },
  summaryCard: {
    padding: 18,
    gap: 6,
  },
  titleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  renameBtn: {
    padding: 4,
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  renameInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    paddingVertical: 4,
    borderBottomWidth: 1.5,
  },
  txTitleLarge: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  amountHero: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 2,
  },
  budgetImpact: {
    fontSize: 14,
    fontWeight: '600',
  },
  statusNote: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  rawBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  rawLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  rawText: {
    fontSize: 13,
    lineHeight: 18,
  },
  bucketCard: {
    padding: 12,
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
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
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
