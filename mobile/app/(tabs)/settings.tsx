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
  checkHealth,
  createRule,
  deleteEnvelope,
  deleteRule,
  getBudgetSettings,
  getSafeToSpend,
  listCategories,
  listEnvelopes,
  listRules,
  reapplyRules,
  updateBudgetSettings,
  upsertEnvelope,
} from '@/src/api/client';
import type {
  BudgetEnvelopeDto,
  CategoryDto,
  CategoryRuleDto,
  HealthResponse,
  RuleMatchField,
  RuleMatchType,
  SavingsIntensity,
} from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  hapticSuccess,
  IconBadge,
  PrimaryButton,
  SectionHeader,
  SegmentedControl,
  SheetHeader,
} from '@/src/components/AppleUI';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import { formatCycleLabel, formatZar, shiftCycleKey } from '@/src/utils/format';
import {
  DEFAULT_REMINDERS,
  loadReminderSettings,
  type ReminderSettings,
  syncReminders,
} from '@/src/utils/notifications';

type SettingsTab = 'PLAN' | 'CAPS' | 'RULES' | 'SERVER';

const SETTINGS_SEGMENTS: { value: SettingsTab; label: string }[] = [
  { value: 'PLAN', label: 'Plan' },
  { value: 'CAPS', label: 'Caps' },
  { value: 'RULES', label: 'Rules' },
  { value: 'SERVER', label: 'Server' },
];

const SERVER_PRESETS = [
  { label: 'Wi-Fi', url: 'http://10.17.219.44:8080' },
  { label: 'Tailscale', url: 'http://100.94.91.112:8080' },
  { label: 'Localhost', url: 'http://localhost:8080' },
];

const INTENSITY_OPTIONS: {
  key: SavingsIntensity;
  title: string;
  subtitle: string;
}[] = [
  {
    key: 'BALANCED',
    title: 'Balanced · 40%',
    subtitle: 'Saves 40% of surplus after essential spending',
  },
  {
    key: 'FOCUSED',
    title: 'Focused · 60%',
    subtitle: 'Saves 60% of surplus after essential spending',
  },
  {
    key: 'STRICT',
    title: 'Strict · 75%',
    subtitle: 'Saves 75% of surplus after essential spending',
  },
];

const MATCH_FIELDS: { value: RuleMatchField; label: string }[] = [
  { value: 'ANY', label: 'Any' },
  { value: 'DESCRIPTION', label: 'Merchant' },
  { value: 'ORIGINAL_DESCRIPTION', label: 'Original' },
];

const MATCH_TYPES: { value: RuleMatchType; label: string }[] = [
  { value: 'CONTAINS', label: 'Contains' },
  { value: 'STARTS_WITH', label: 'Starts with' },
  { value: 'REGEX', label: 'Regex' },
];

export default function SettingsScreen() {
  const theme = useTheme();
  const {
    serverUrl,
    apiKey,
    apiConfig,
    isHydrated,
    dataVersion,
    setServerConfig,
    bumpDataVersion,
  } = useAppConfig();

  const [section, setSection] = useState<SettingsTab>('PLAN');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Plan state
  const [cycleStartDay, setCycleStartDay] = useState(22);
  const [adjustFriday, setAdjustFriday] = useState(true);
  const [includePending, setIncludePending] = useState(true);
  const [intensity, setIntensity] = useState<SavingsIntensity>('FOCUSED');
  const [savingPlan, setSavingPlan] = useState(false);
  const [reminders, setReminders] =
    useState<ReminderSettings>(DEFAULT_REMINDERS);

  // Categories, Caps & Rules
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [envelopes, setEnvelopes] = useState<BudgetEnvelopeDto[]>([]);
  const [rules, setRules] = useState<CategoryRuleDto[]>([]);
  const [reapplying, setReapplying] = useState(false);

  // Cap Sheet
  const [capSheetOpen, setCapSheetOpen] = useState(false);
  const [envCycleKey, setEnvCycleKey] = useState('');
  const [envCategoryId, setEnvCategoryId] = useState<number | null>(null);
  const [envLimitRands, setEnvLimitRands] = useState('500');
  const [envAlertPct, setEnvAlertPct] = useState(80);
  const [savingCap, setSavingCap] = useState(false);

  // Rule Sheet
  const [ruleSheetOpen, setRuleSheetOpen] = useState(false);
  const [ruleCatId, setRuleCatId] = useState<number | null>(null);
  const [ruleField, setRuleField] = useState<RuleMatchField>('ANY');
  const [ruleType, setRuleType] = useState<RuleMatchType>('CONTAINS');
  const [rulePattern, setRulePattern] = useState('');
  const [rulePriority, setRulePriority] = useState('10');
  const [savingRule, setSavingRule] = useState(false);

  // Server state
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [keyInput, setKeyInput] = useState(apiKey);
  const [testingServer, setTestingServer] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    setUrlInput(serverUrl);
    setKeyInput(apiKey);
  }, [serverUrl, apiKey]);

  useEffect(() => {
    void loadReminderSettings().then(setReminders);
  }, []);

  const loadBackendConfig = useCallback(async () => {
    if (!isHydrated) return;
    try {
      const targetCycle =
        envCycleKey || (await getSafeToSpend(apiConfig)).cycleKey;
      if (!envCycleKey) {
        setEnvCycleKey(targetCycle);
      }
      const [settings, cats, envs, ruleList] = await Promise.all([
        getBudgetSettings(apiConfig),
        listCategories(apiConfig),
        listEnvelopes(apiConfig, targetCycle),
        listRules(apiConfig),
      ]);
      setCycleStartDay(settings.cycleStartDay);
      setAdjustFriday(settings.adjustWeekendToPreviousFriday);
      setIncludePending(settings.includePendingInSafeToSpend);
      setIntensity(settings.savingsIntensity);
      setCategories(cats);
      setEnvelopes(envs);
      setRules(ruleList);
      if (cats.length > 0) {
        setEnvCategoryId((prev) => prev ?? cats[0].id);
        setRuleCatId((prev) => prev ?? cats[0].id);
      }
    } catch {
      // Allow switching to Server tab while offline
    }
  }, [apiConfig, envCycleKey, isHydrated]);

  useEffect(() => {
    void loadBackendConfig();
  }, [loadBackendConfig, dataVersion]);

  async function handleSavePlan() {
    setSavingPlan(true);
    setNotice(null);
    try {
      await updateBudgetSettings(apiConfig, {
        cycleStartDay,
        adjustWeekendToPreviousFriday: adjustFriday,
        savingsIntensity: intensity,
        includePendingInSafeToSpend: includePending,
      });
      hapticSuccess();
      bumpDataVersion();
      setNotice({ ok: true, text: 'Plan settings saved.' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to save plan',
      });
    } finally {
      setSavingPlan(false);
    }
  }

  async function handleToggleReminder(
    key: keyof ReminderSettings,
    val: boolean
  ) {
    const next = { ...reminders, [key]: val };
    setReminders(next);
    const res = await syncReminders(next, cycleStartDay);
    if (!res.ok && res.error) {
      setNotice({ ok: false, text: res.error });
    } else {
      setNotice({ ok: true, text: 'Reminders updated.' });
    }
  }

  function openEditCap(env: BudgetEnvelopeDto) {
    hapticSelection();
    setEnvCategoryId(env.category.id);
    setEnvCycleKey(env.cycleKey);
    setEnvLimitRands(String(Math.round(env.limitCents / 100)));
    setEnvAlertPct(env.alertThresholdPct);
    setCapSheetOpen(true);
  }

  async function handleSaveCap() {
    if (envCategoryId == null) return;
    const rands = Number(envLimitRands.replace(/[^0-9.]/g, ''));
    if (Number.isNaN(rands) || rands < 0) {
      setNotice({ ok: false, text: 'Enter a valid Rand limit.' });
      return;
    }
    setSavingCap(true);
    setNotice(null);
    try {
      await upsertEnvelope(apiConfig, {
        categoryId: envCategoryId,
        cycleKey: envCycleKey,
        limitCents: Math.round(rands * 100),
        alertThresholdPct: envAlertPct,
      });
      setCapSheetOpen(false);
      hapticSuccess();
      bumpDataVersion();
      setNotice({ ok: true, text: 'Spending cap saved.' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to save cap',
      });
    } finally {
      setSavingCap(false);
    }
  }

  async function handleDeleteCap(id: number) {
    hapticSelection();
    try {
      await deleteEnvelope(apiConfig, id);
      bumpDataVersion();
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to delete cap',
      });
    }
  }

  async function handleReapplyRules() {
    setReapplying(true);
    setNotice(null);
    try {
      const res = await reapplyRules(apiConfig);
      hapticSuccess();
      bumpDataVersion();
      setNotice({
        ok: true,
        text: `Checked ${res.evaluatedTransactions} unlocked transactions, updated ${res.updatedTransactions}.`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to reapply rules',
      });
    } finally {
      setReapplying(false);
    }
  }

  async function handleCreateRule() {
    if (ruleCatId == null || !rulePattern.trim()) return;
    setSavingRule(true);
    setNotice(null);
    try {
      await createRule(apiConfig, {
        categoryId: ruleCatId,
        matchField: ruleField,
        matchType: ruleType,
        pattern: rulePattern.trim(),
        priority: Number(rulePriority) || 10,
        active: true,
      });
      setRulePattern('');
      setRuleSheetOpen(false);
      hapticSuccess();
      bumpDataVersion();
      setNotice({ ok: true, text: 'Merchant rule added.' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to create rule',
      });
    } finally {
      setSavingRule(false);
    }
  }

  async function handleDeleteRule(id: number) {
    hapticSelection();
    try {
      await deleteRule(apiConfig, id);
      bumpDataVersion();
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to delete rule',
      });
    }
  }

  async function handleSaveServer() {
    setTestingServer(true);
    setNotice(null);
    setHealth(null);
    try {
      await setServerConfig(urlInput, keyInput);
      const res = await checkHealth(urlInput, keyInput);
      setHealth(res);
      hapticSuccess();
      setNotice({
        ok: true,
        text: `Connected to ${res.app} v${res.version}.`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to reach API',
      });
    } finally {
      setTestingServer(false);
    }
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.groupedBg }]}
      edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}>
        <Text style={[styles.largeTitle, { color: theme.label }]}>
          Settings
        </Text>

        <SegmentedControl
          options={SETTINGS_SEGMENTS}
          value={section}
          onChange={(next) => {
            setNotice(null);
            setSection(next);
          }}
        />

        {notice && (
          <GroupedCard style={styles.noticeRow}>
            <SymbolView
              name={
                notice.ok
                  ? {
                      ios: 'checkmark.circle.fill',
                      android: 'check_circle',
                      web: 'check_circle',
                    }
                  : {
                      ios: 'exclamationmark.triangle.fill',
                      android: 'warning',
                      web: 'warning',
                    }
              }
              tintColor={notice.ok ? theme.positive : theme.destructive}
              size={18}
            />
            <Text
              style={[
                styles.footnote,
                styles.flexOne,
                { color: notice.ok ? theme.label : theme.destructive },
              ]}>
              {notice.text}
            </Text>
          </GroupedCard>
        )}

        {/* PLAN TAB */}
        {section === 'PLAN' && (
          <>
            <SectionHeader title="Payday schedule" />
            <GroupedCard>
              <View style={styles.settingsRow}>
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    Payday day
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    Day {cycleStartDay} of each month
                  </Text>
                </View>
                <View
                  style={[
                    styles.stepper,
                    { backgroundColor: theme.surfaceSecondary },
                  ]}>
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setCycleStartDay((d) => Math.max(1, d - 1));
                    }}
                    style={styles.stepperBtn}>
                    <SymbolView
                      name={{ ios: 'minus', android: 'remove', web: 'remove' }}
                      tintColor={theme.label}
                      size={14}
                    />
                  </Pressable>
                  <View
                    style={[
                      styles.stepperDivider,
                      { backgroundColor: theme.separator },
                    ]}
                  />
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setCycleStartDay((d) => Math.min(28, d + 1));
                    }}
                    style={styles.stepperBtn}>
                    <SymbolView
                      name={{ ios: 'plus', android: 'add', web: 'add' }}
                      tintColor={theme.label}
                      size={14}
                    />
                  </Pressable>
                </View>
              </View>

              <HairlineSeparator insetLeft={16} />

              <View style={styles.settingsRow}>
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    Shift weekend payday to Friday
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    Moves Saturday or Sunday to the preceding Friday
                  </Text>
                </View>
                <Switch
                  value={adjustFriday}
                  onValueChange={setAdjustFriday}
                  trackColor={{
                    false: theme.surfaceSecondary,
                    true: theme.tint,
                  }}
                />
              </View>

              <HairlineSeparator insetLeft={16} />

              <View style={styles.settingsRow}>
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    Count pending swipes
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    Deducts unposted Capitec holds from Safe to Spend
                  </Text>
                </View>
                <Switch
                  value={includePending}
                  onValueChange={setIncludePending}
                  trackColor={{
                    false: theme.surfaceSecondary,
                    true: theme.tint,
                  }}
                />
              </View>
            </GroupedCard>

            <SectionHeader title="Savings intensity" />
            <GroupedCard>
              {INTENSITY_OPTIONS.map((opt, idx) => {
                const selected = intensity === opt.key;
                return (
                  <React.Fragment key={opt.key}>
                    {idx > 0 && <HairlineSeparator insetLeft={16} />}
                    <Pressable
                      onPress={() => {
                        hapticSelection();
                        setIntensity(opt.key);
                      }}
                      style={styles.settingsRow}>
                      <View style={styles.flexOne}>
                        <Text style={[styles.rowTitle, { color: theme.label }]}>
                          {opt.title}
                        </Text>
                        <Text
                          style={[
                            styles.footnote,
                            { color: theme.secondaryLabel },
                          ]}>
                          {opt.subtitle}
                        </Text>
                      </View>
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

            <PrimaryButton
              label="Save plan"
              onPress={handleSavePlan}
              loading={savingPlan}
            />

            <SectionHeader title="Reminders" />
            <GroupedCard>
              <View style={styles.settingsRow}>
                <IconBadge
                  name={{
                    ios: 'bell.fill',
                    android: 'notifications',
                    web: 'notifications',
                  }}
                  color={theme.tint}
                  backgroundColor={theme.tintSoft}
                />
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    Sunday CSV check-in
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    Every Sunday at 18:00
                  </Text>
                </View>
                <Switch
                  value={reminders.weeklyCheckIn}
                  onValueChange={(v) =>
                    handleToggleReminder('weeklyCheckIn', v)
                  }
                  trackColor={{
                    false: theme.surfaceSecondary,
                    true: theme.tint,
                  }}
                />
              </View>

              <HairlineSeparator insetLeft={60} />

              <View style={styles.settingsRow}>
                <IconBadge
                  name={{
                    ios: 'calendar',
                    android: 'schedule',
                    web: 'schedule',
                  }}
                  color={theme.blue}
                  backgroundColor={theme.blueSoft}
                />
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    Payday split reminder
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    Day {cycleStartDay} at 08:30
                  </Text>
                </View>
                <Switch
                  value={reminders.paydayReminder}
                  onValueChange={(v) =>
                    handleToggleReminder('paydayReminder', v)
                  }
                  trackColor={{
                    false: theme.surfaceSecondary,
                    true: theme.tint,
                  }}
                />
              </View>
            </GroupedCard>
          </>
        )}

        {/* CAPS TAB */}
        {section === 'CAPS' && (
          <>
            <SectionHeader
              title="Monthly caps"
              trailing={
                <View style={styles.cycleInline}>
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setEnvCycleKey((k) => (k ? shiftCycleKey(k, -1) : k));
                    }}
                    hitSlop={10}>
                    <SymbolView
                      name={{
                        ios: 'chevron.left',
                        android: 'chevron_left',
                        web: 'chevron_left',
                      }}
                      tintColor={theme.tint}
                      size={14}
                    />
                  </Pressable>
                  <Text style={[styles.footnote, { color: theme.label }]}>
                    {envCycleKey ? formatCycleLabel(envCycleKey) : '...'}
                  </Text>
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setEnvCycleKey((k) => (k ? shiftCycleKey(k, 1) : k));
                    }}
                    hitSlop={10}>
                    <SymbolView
                      name={{
                        ios: 'chevron.right',
                        android: 'chevron_right',
                        web: 'chevron_right',
                      }}
                      tintColor={theme.tint}
                      size={14}
                    />
                  </Pressable>
                </View>
              }
            />

            <GroupedCard>
              {envelopes.length === 0 ? (
                <View style={styles.emptyBlock}>
                  <Text
                    style={[
                      styles.subheadline,
                      { color: theme.secondaryLabel },
                    ]}>
                    No spending caps set for this cycle.
                  </Text>
                </View>
              ) : (
                envelopes.map((env, idx) => (
                  <React.Fragment key={env.id}>
                    {idx > 0 && <HairlineSeparator insetLeft={44} />}
                    <Pressable
                      onPress={() => openEditCap(env)}
                      style={styles.settingsRow}>
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: env.category.colorHex },
                        ]}
                      />
                      <View style={styles.flexOne}>
                        <Text style={[styles.rowTitle, { color: theme.label }]}>
                          {env.category.name}
                        </Text>
                        <Text
                          style={[
                            styles.footnote,
                            styles.tabular,
                            { color: theme.secondaryLabel },
                          ]}>
                          {formatZar(env.limitCents, { wholeRands: true })}{' '}
                          limit · warn at {env.alertThresholdPct}%
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => handleDeleteCap(env.id)}
                        hitSlop={10}>
                        <SymbolView
                          name={{
                            ios: 'trash',
                            android: 'delete',
                            web: 'delete',
                          }}
                          tintColor={theme.destructive}
                          size={16}
                        />
                      </Pressable>
                    </Pressable>
                  </React.Fragment>
                ))
              )}
              <HairlineSeparator insetLeft={16} />
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setCapSheetOpen(true);
                }}
                style={styles.actionLinkRow}>
                <SymbolView
                  name={{ ios: 'plus', android: 'add', web: 'add' }}
                  tintColor={theme.tint}
                  size={16}
                />
                <Text style={[styles.actionLinkText, { color: theme.tint }]}>
                  Add spending cap
                </Text>
              </Pressable>
            </GroupedCard>
          </>
        )}

        {/* RULES TAB */}
        {section === 'RULES' && (
          <>
            <GroupedCard>
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setRuleSheetOpen(true);
                }}
                style={styles.actionLinkRow}>
                <SymbolView
                  name={{ ios: 'plus', android: 'add', web: 'add' }}
                  tintColor={theme.tint}
                  size={16}
                />
                <Text style={[styles.actionLinkText, { color: theme.tint }]}>
                  Add merchant rule
                </Text>
              </Pressable>
              <HairlineSeparator insetLeft={16} />
              <Pressable
                onPress={handleReapplyRules}
                disabled={reapplying}
                style={styles.actionLinkRow}>
                {reapplying ? (
                  <ActivityIndicator size="small" color={theme.tint} />
                ) : (
                  <SymbolView
                    name={{
                      ios: 'arrow.clockwise',
                      android: 'refresh',
                      web: 'refresh',
                    }}
                    tintColor={theme.blue}
                    size={16}
                  />
                )}
                <Text style={[styles.actionLinkText, { color: theme.blue }]}>
                  Re-apply rules to unlocked transactions
                </Text>
              </Pressable>
            </GroupedCard>

            <SectionHeader title={`Active rules (${rules.length})`} />
            <GroupedCard>
              {rules.map((r, idx) => (
                <React.Fragment key={r.id}>
                  {idx > 0 && <HairlineSeparator insetLeft={16} />}
                  <View style={styles.settingsRow}>
                    <View style={styles.flexOne}>
                      <Text style={[styles.rowTitle, { color: theme.label }]}>
                        {r.pattern}
                      </Text>
                      <Text
                        style={[
                          styles.footnote,
                          { color: theme.secondaryLabel },
                        ]}>
                        {r.category.name} · {r.matchType.toLowerCase()} · P
                        {r.priority}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleDeleteRule(r.id)}
                      hitSlop={10}>
                      <SymbolView
                        name={{
                          ios: 'trash',
                          android: 'delete',
                          web: 'delete',
                        }}
                        tintColor={theme.destructive}
                        size={16}
                      />
                    </Pressable>
                  </View>
                </React.Fragment>
              ))}
            </GroupedCard>
          </>
        )}

        {/* SERVER TAB */}
        {section === 'SERVER' && (
          <>
            <SectionHeader title="Backend connection" />
            <GroupedCard>
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Server URL
                </Text>
                <TextInput
                  value={urlInput}
                  onChangeText={setUrlInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  placeholder="http://10.17.219.44:8080"
                  placeholderTextColor={theme.tertiaryLabel}
                  style={[styles.formInput, { color: theme.label }]}
                />
              </View>
              <HairlineSeparator insetLeft={16} />
              <View style={styles.presetWrap}>
                {SERVER_PRESETS.map((p) => (
                  <Pressable
                    key={p.label}
                    onPress={() => {
                      hapticSelection();
                      setUrlInput(p.url);
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor:
                          urlInput === p.url
                            ? theme.tintSoft
                            : theme.surfaceSecondary,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.presetChipText,
                        {
                          color:
                            urlInput === p.url
                              ? theme.tint
                              : theme.secondaryLabel,
                        },
                      ]}>
                      {p.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <HairlineSeparator insetLeft={16} />
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  API key (optional)
                </Text>
                <TextInput
                  value={keyInput}
                  onChangeText={setKeyInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  placeholder="Leave blank for local dev"
                  placeholderTextColor={theme.tertiaryLabel}
                  style={[styles.formInput, { color: theme.label }]}
                />
              </View>
            </GroupedCard>

            <PrimaryButton
              label="Save and test connection"
              onPress={handleSaveServer}
              loading={testingServer}
            />

            {health && (
              <Text style={[styles.caption, { color: theme.secondaryLabel }]}>
                {health.app} v{health.version} · {health.timestamp}
              </Text>
            )}
          </>
        )}
      </ScrollView>

      {/* Add / Edit Cap Native PageSheet */}
      <Modal
        visible={capSheetOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setCapSheetOpen(false)}>
        <SafeAreaView
          style={[styles.sheetSafe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="Spending cap"
            onCancel={() => setCapSheetOpen(false)}
            onDone={handleSaveCap}
            saving={savingCap}
          />
          <ScrollView contentContainerStyle={styles.sheetScroll}>
            <GroupedCard>
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Cycle (YYYY-MM)
                </Text>
                <TextInput
                  value={envCycleKey}
                  onChangeText={setEnvCycleKey}
                  style={[styles.formInput, { color: theme.label }]}
                />
              </View>
              <HairlineSeparator insetLeft={16} />
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Monthly limit (Rands)
                </Text>
                <TextInput
                  value={envLimitRands}
                  onChangeText={setEnvLimitRands}
                  keyboardType="numeric"
                  style={[styles.formInput, { color: theme.label }]}
                />
              </View>
              <HairlineSeparator insetLeft={16} />
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Warn at
                </Text>
                <View style={styles.presetWrapInline}>
                  {[70, 80, 90].map((pct) => (
                    <Pressable
                      key={pct}
                      onPress={() => {
                        hapticSelection();
                        setEnvAlertPct(pct);
                      }}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor:
                            envAlertPct === pct
                              ? theme.tintSoft
                              : theme.surfaceSecondary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.presetChipText,
                          {
                            color:
                              envAlertPct === pct
                                ? theme.tint
                                : theme.secondaryLabel,
                          },
                        ]}>
                        {pct}%
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </GroupedCard>

            <GroupedCard>
              {categories
                .filter((c) => c.countsAsSpending)
                .map((cat, idx) => {
                  const selected = envCategoryId === cat.id;
                  return (
                    <React.Fragment key={cat.id}>
                      {idx > 0 && <HairlineSeparator insetLeft={44} />}
                      <Pressable
                        onPress={() => {
                          hapticSelection();
                          setEnvCategoryId(cat.id);
                        }}
                        style={styles.settingsRow}>
                        <View
                          style={[
                            styles.dot,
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
        </SafeAreaView>
      </Modal>

      {/* Add Rule Native PageSheet */}
      <Modal
        visible={ruleSheetOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setRuleSheetOpen(false)}>
        <SafeAreaView
          style={[styles.sheetSafe, { backgroundColor: theme.groupedBg }]}
          edges={['top', 'bottom']}>
          <SheetHeader
            title="New merchant rule"
            onCancel={() => setRuleSheetOpen(false)}
            onDone={handleCreateRule}
            saving={savingRule}
          />
          <ScrollView contentContainerStyle={styles.sheetScroll}>
            <GroupedCard>
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Match text
                </Text>
                <TextInput
                  value={rulePattern}
                  onChangeText={setRulePattern}
                  placeholder="e.g. UBER EATS"
                  placeholderTextColor={theme.tertiaryLabel}
                  autoCapitalize="none"
                  style={[styles.formInput, { color: theme.label }]}
                />
              </View>
              <HairlineSeparator insetLeft={16} />
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Priority (lower runs first)
                </Text>
                <TextInput
                  value={rulePriority}
                  onChangeText={setRulePriority}
                  keyboardType="numeric"
                  style={[styles.formInput, { color: theme.label }]}
                />
              </View>
              <HairlineSeparator insetLeft={16} />
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Field
                </Text>
                <SegmentedControl
                  options={MATCH_FIELDS}
                  value={ruleField}
                  onChange={setRuleField}
                />
              </View>
              <HairlineSeparator insetLeft={16} />
              <View style={styles.formField}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Match type
                </Text>
                <SegmentedControl
                  options={MATCH_TYPES}
                  value={ruleType}
                  onChange={setRuleType}
                />
              </View>
            </GroupedCard>

            <GroupedCard>
              {categories.map((cat, idx) => {
                const selected = ruleCatId === cat.id;
                return (
                  <React.Fragment key={cat.id}>
                    {idx > 0 && <HairlineSeparator insetLeft={44} />}
                    <Pressable
                      onPress={() => {
                        hapticSelection();
                        setRuleCatId(cat.id);
                      }}
                      style={styles.settingsRow}>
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
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 112,
    gap: 12,
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 54,
    gap: 12,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '400',
    letterSpacing: -0.2,
  },
  subheadline: {
    fontSize: 15,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
  },
  caption: {
    fontSize: 12,
    paddingHorizontal: 4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9,
    height: 32,
  },
  stepperBtn: {
    width: 38,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
  },
  cycleInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyBlock: {
    padding: 18,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  actionLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 50,
    gap: 10,
  },
  actionLinkText: {
    fontSize: 16,
    fontWeight: '500',
  },
  formField: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 6,
  },
  formInput: {
    fontSize: 16,
    paddingVertical: 2,
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  presetWrapInline: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  presetChip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipText: {
    fontSize: 13,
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
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
