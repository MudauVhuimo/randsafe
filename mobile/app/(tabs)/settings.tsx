import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
import { useAppConfig } from '@/src/context/AppConfigContext';
import { Colors } from '@/src/theme/colors';
import { formatZar, shiftCycleKey } from '@/src/utils/format';
import {
  DEFAULT_REMINDERS,
  loadReminderSettings,
  type ReminderSettings,
  syncReminders,
} from '@/src/utils/notifications';

type SettingsSection = 'PLAN' | 'ENVELOPES' | 'RULES' | 'SERVER';

const PRESETS = [
  { label: 'Wi-Fi LAN', url: 'http://10.17.219.44:8080' },
  { label: 'Tailscale', url: 'http://100.94.91.112:8080' },
  { label: 'Localhost', url: 'http://localhost:8080' },
];

const INTENSITY_OPTIONS: {
  key: SavingsIntensity;
  title: string;
  pct: number;
  desc: string;
}[] = [
  {
    key: 'BALANCED',
    title: 'Balanced',
    pct: 40,
    desc: 'Locks 40% of saveable surplus after essentials',
  },
  {
    key: 'FOCUSED',
    title: 'Focused',
    pct: 60,
    desc: 'Locks 60% of saveable surplus — recommended default',
  },
  {
    key: 'STRICT',
    title: 'Strict',
    pct: 75,
    desc: 'Locks 75% of saveable surplus for aggressive goals',
  },
];

const MATCH_FIELDS: RuleMatchField[] = [
  'ANY',
  'DESCRIPTION',
  'ORIGINAL_DESCRIPTION',
];
const MATCH_TYPES: RuleMatchType[] = ['CONTAINS', 'STARTS_WITH', 'REGEX'];

export default function SettingsScreen() {
  const {
    serverUrl,
    apiKey,
    apiConfig,
    isHydrated,
    dataVersion,
    setServerConfig,
    bumpDataVersion,
  } = useAppConfig();

  const [section, setSection] = useState<SettingsSection>('PLAN');
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Plan State
  const [cycleStartDay, setCycleStartDay] = useState(22);
  const [adjustFriday, setAdjustFriday] = useState(true);
  const [includePending, setIncludePending] = useState(true);
  const [intensity, setIntensity] = useState<SavingsIntensity>('FOCUSED');
  const [savingPlan, setSavingPlan] = useState(false);
  const [reminders, setReminders] =
    useState<ReminderSettings>(DEFAULT_REMINDERS);

  // Categories, Envelopes & Rules
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [envelopes, setEnvelopes] = useState<BudgetEnvelopeDto[]>([]);
  const [rules, setRules] = useState<CategoryRuleDto[]>([]);
  const [reapplying, setReapplying] = useState(false);

  // Envelope Modal
  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [envCycleKey, setEnvCycleKey] = useState('');
  const [envCategoryId, setEnvCategoryId] = useState<number | null>(null);
  const [envLimitRands, setEnvLimitRands] = useState('600');
  const [envAlertPct, setEnvAlertPct] = useState(80);
  const [savingEnv, setSavingEnv] = useState(false);

  // Rule Modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleCatId, setRuleCatId] = useState<number | null>(null);
  const [ruleField, setRuleField] = useState<RuleMatchField>('ANY');
  const [ruleType, setRuleType] = useState<RuleMatchType>('CONTAINS');
  const [rulePattern, setRulePattern] = useState('');
  const [rulePriority, setRulePriority] = useState('10');
  const [savingRule, setSavingRule] = useState(false);

  // Server Tab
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
      // Server offline; user can still switch to Server tab
    }
  }, [apiConfig, envCycleKey, isHydrated]);

  function openEditEnvelope(env: BudgetEnvelopeDto) {
    setEnvCategoryId(env.category.id);
    setEnvCycleKey(env.cycleKey);
    setEnvLimitRands(String(Math.round(env.limitCents / 100)));
    setEnvAlertPct(env.alertThresholdPct);
    setEnvModalOpen(true);
  }

  useEffect(() => {
    void loadBackendConfig();
  }, [loadBackendConfig, dataVersion]);

  async function handleSavePlan() {
    setSavingPlan(true);
    setBanner(null);
    try {
      await updateBudgetSettings(apiConfig, {
        cycleStartDay,
        adjustWeekendToPreviousFriday: adjustFriday,
        savingsIntensity: intensity,
        includePendingInSafeToSpend: includePending,
      });
      bumpDataVersion();
      setBanner({ ok: true, text: 'Payday & auto-save plan updated.' });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save plan',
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
      setBanner({ ok: false, text: res.error });
    } else {
      setBanner({ ok: true, text: 'Notification schedule updated.' });
    }
  }

  async function handleSaveEnvelope() {
    if (envCategoryId == null) return;
    const rands = Number(envLimitRands.replace(/[^0-9.]/g, ''));
    if (Number.isNaN(rands) || rands < 0) {
      setBanner({ ok: false, text: 'Enter a valid Rand limit.' });
      return;
    }
    setSavingEnv(true);
    setBanner(null);
    try {
      await upsertEnvelope(apiConfig, {
        categoryId: envCategoryId,
        cycleKey: envCycleKey,
        limitCents: Math.round(rands * 100),
        alertThresholdPct: envAlertPct,
      });
      setEnvModalOpen(false);
      bumpDataVersion();
      setBanner({ ok: true, text: `Saved envelope for ${envCycleKey}.` });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save envelope',
      });
    } finally {
      setSavingEnv(false);
    }
  }

  async function handleDeleteEnvelope(id: number) {
    try {
      await deleteEnvelope(apiConfig, id);
      bumpDataVersion();
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to delete envelope',
      });
    }
  }

  async function handleReapplyRules() {
    setReapplying(true);
    setBanner(null);
    try {
      const res = await reapplyRules(apiConfig);
      bumpDataVersion();
      setBanner({
        ok: true,
        text: `Evaluated ${res.evaluatedTransactions} unlocked transactions — updated ${res.updatedTransactions}.`,
      });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to reapply rules',
      });
    } finally {
      setReapplying(false);
    }
  }

  async function handleCreateRule() {
    if (ruleCatId == null || !rulePattern.trim()) return;
    setSavingRule(true);
    setBanner(null);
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
      setRuleModalOpen(false);
      bumpDataVersion();
      setBanner({ ok: true, text: 'Categorisation rule created.' });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to create rule',
      });
    } finally {
      setSavingRule(false);
    }
  }

  async function handleDeleteRule(id: number) {
    try {
      await deleteRule(apiConfig, id);
      bumpDataVersion();
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to delete rule',
      });
    }
  }

  async function handleSaveServer() {
    setTestingServer(true);
    setBanner(null);
    setHealth(null);
    try {
      await setServerConfig(urlInput, keyInput);
      const res = await checkHealth(urlInput, keyInput);
      setHealth(res);
      setBanner({
        ok: true,
        text: `Connected to ${res.app} v${res.version}.`,
      });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to reach API',
      });
    } finally {
      setTestingServer(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Settings</Text>

        {/* Segmented Control */}
        <View style={styles.segmentRow}>
          {(['PLAN', 'ENVELOPES', 'RULES', 'SERVER'] as SettingsSection[]).map(
            (tab) => {
              const active = section === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => {
                    setBanner(null);
                    setSection(tab);
                  }}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}>
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}>
                    {tab}
                  </Text>
                </Pressable>
              );
            }
          )}
        </View>

        {banner && (
          <View
            style={[
              styles.banner,
              banner.ok ? styles.bannerOk : styles.bannerErr,
            ]}>
            <Text
              style={banner.ok ? styles.bannerOkText : styles.bannerErrText}>
              {banner.text}
            </Text>
          </View>
        )}

        {/* PLAN SECTION */}
        {section === 'PLAN' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Payday &amp; Auto-Save Plan</Text>

              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <Text style={styles.rowTitle}>Allowance Payday Day</Text>
                  <Text style={styles.rowSub}>Day of month (1–28)</Text>
                </View>
                <View style={styles.stepper}>
                  <Pressable
                    onPress={() => setCycleStartDay((d) => Math.max(1, d - 1))}
                    style={styles.stepBtn}>
                    <Text style={styles.stepBtnText}>-</Text>
                  </Pressable>
                  <Text style={styles.dayValue}>{cycleStartDay}</Text>
                  <Pressable
                    onPress={() => setCycleStartDay((d) => Math.min(28, d + 1))}
                    style={styles.stepBtn}>
                    <Text style={styles.stepBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <Text style={styles.rowTitle}>
                    Shift Weekend Payday to Friday
                  </Text>
                  <Text style={styles.rowSub}>
                    Moves Sat/Sun payday to preceding Friday
                  </Text>
                </View>
                <Switch
                  value={adjustFriday}
                  onValueChange={setAdjustFriday}
                  trackColor={{
                    false: Colors.borderStrong,
                    true: Colors.emerald,
                  }}
                  thumbColor={Colors.text}
                />
              </View>

              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <Text style={styles.rowTitle}>
                    Include Pending Swipes in Safe-to-Spend
                  </Text>
                  <Text style={styles.rowSub}>
                    Deducts unposted Capitec card holds immediately
                  </Text>
                </View>
                <Switch
                  value={includePending}
                  onValueChange={setIncludePending}
                  trackColor={{
                    false: Colors.borderStrong,
                    true: Colors.emerald,
                  }}
                  thumbColor={Colors.text}
                />
              </View>

              <Text style={styles.sectionSubLabel}>
                NON-CHEATABLE SAVINGS TIER
              </Text>
              <View style={styles.tierList}>
                {INTENSITY_OPTIONS.map((opt) => {
                  const selected = intensity === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setIntensity(opt.key)}
                      style={[
                        styles.tierCard,
                        selected && styles.tierCardSelected,
                      ]}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.tierTitle}>{opt.title}</Text>
                        <Text style={styles.tierPct}>
                          {opt.pct}% of surplus
                        </Text>
                      </View>
                      <Text style={styles.rowSub}>{opt.desc}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={handleSavePlan}
                disabled={savingPlan}
                style={styles.primaryBtn}>
                {savingPlan ? (
                  <ActivityIndicator color={Colors.emeraldBg} />
                ) : (
                  <Text style={styles.primaryBtnText}>Save Plan Settings</Text>
                )}
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Local iPhone Reminders</Text>
              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <Text style={styles.rowTitle}>
                    Sunday CSV Check-In (18:00)
                  </Text>
                  <Text style={styles.rowSub}>
                    Weekly 60-second reminder to sync your Capitec statement
                  </Text>
                </View>
                <Switch
                  value={reminders.weeklyCheckIn}
                  onValueChange={(v) =>
                    handleToggleReminder('weeklyCheckIn', v)
                  }
                  trackColor={{
                    false: Colors.borderStrong,
                    true: Colors.emerald,
                  }}
                  thumbColor={Colors.text}
                />
              </View>

              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <Text style={styles.rowTitle}>
                    Payday Morning Plan (Day {cycleStartDay} • 08:30)
                  </Text>
                  <Text style={styles.rowSub}>
                    Check your Lock / Card / Cash split before spending
                  </Text>
                </View>
                <Switch
                  value={reminders.paydayReminder}
                  onValueChange={(v) =>
                    handleToggleReminder('paydayReminder', v)
                  }
                  trackColor={{
                    false: Colors.borderStrong,
                    true: Colors.emerald,
                  }}
                  thumbColor={Colors.text}
                />
              </View>
            </View>
          </>
        )}

        {/* ENVELOPES SECTION */}
        {section === 'ENVELOPES' && (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() =>
                    setEnvCycleKey((k) => (k ? shiftCycleKey(k, -1) : k))
                  }
                  style={styles.stepBtn}>
                  <Text style={styles.stepBtnText}>◀</Text>
                </Pressable>
                <Text style={styles.cardTitle}>
                  Envelopes ({envCycleKey || '...'})
                </Text>
                <Pressable
                  onPress={() =>
                    setEnvCycleKey((k) => (k ? shiftCycleKey(k, 1) : k))
                  }
                  style={styles.stepBtn}>
                  <Text style={styles.stepBtnText}>▶</Text>
                </Pressable>
              </View>
              <Pressable
                onPress={() => setEnvModalOpen(true)}
                style={styles.smallPrimaryBtn}>
                <Text style={styles.smallPrimaryText}>+ Add Cap</Text>
              </Pressable>
            </View>

            {envelopes.length === 0 ? (
              <Text style={styles.rowSub}>
                No category caps set for {envCycleKey}. Add a cap (e.g.
                Takeaways R300) to get early alerts on the Home tab.
              </Text>
            ) : (
              envelopes.map((env) => (
                <Pressable
                  key={env.id}
                  onPress={() => openEditEnvelope(env)}
                  style={styles.itemRow}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: env.category.colorHex },
                    ]}
                  />
                  <View style={styles.flexOne}>
                    <Text style={styles.rowTitle}>{env.category.name}</Text>
                    <Text style={styles.rowSub}>
                      Cap: {formatZar(env.limitCents, { wholeRands: true })} •
                      Warn at {env.alertThresholdPct}% (tap to edit)
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleDeleteEnvelope(env.id)}
                    style={styles.deleteBtn}>
                    <Text style={styles.deleteBtnText}>Delete</Text>
                  </Pressable>
                </Pressable>
              ))
            )}
          </View>
        )}

        {/* RULES SECTION */}
        {section === 'RULES' && (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>
                Merchant Rules ({rules.length})
              </Text>
              <Pressable
                onPress={() => setRuleModalOpen(true)}
                style={styles.smallPrimaryBtn}>
                <Text style={styles.smallPrimaryText}>+ New Rule</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={handleReapplyRules}
              disabled={reapplying}
              style={styles.secondaryBtn}>
              {reapplying ? (
                <ActivityIndicator color={Colors.emerald} />
              ) : (
                <Text style={styles.secondaryBtnText}>
                  Re-apply Rules to Unlocked Transactions
                </Text>
              )}
            </Pressable>

            {rules.map((r) => (
              <View key={r.id} style={styles.itemRow}>
                <View style={styles.priorityBadge}>
                  <Text style={styles.priorityText}>P{r.priority}</Text>
                </View>
                <View style={styles.flexOne}>
                  <Text style={styles.rowTitle}>{r.pattern}</Text>
                  <Text style={styles.rowSub}>
                    {r.matchField} • {r.matchType} → {r.category.name}
                  </Text>
                </View>
                <Pressable
                  onPress={() => handleDeleteRule(r.id)}
                  style={styles.deleteBtn}>
                  <Text style={styles.deleteBtnText}>Del</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* SERVER SECTION */}
        {section === 'SERVER' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Spring Boot Server Connection</Text>
            <Text style={styles.sectionSubLabel}>API BASE URL</Text>
            <TextInput
              value={urlInput}
              onChangeText={setUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="http://10.17.219.44:8080"
              placeholderTextColor={Colors.textSubtle}
              style={styles.input}
            />

            <View style={styles.presetRow}>
              {PRESETS.map((p) => (
                <Pressable
                  key={p.label}
                  onPress={() => setUrlInput(p.url)}
                  style={styles.presetChip}>
                  <Text style={styles.presetChipText}>{p.label}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.sectionSubLabel}>
              OPTIONAL API KEY (X-API-Key)
            </Text>
            <TextInput
              value={keyInput}
              onChangeText={setKeyInput}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              placeholder="Leave blank for local dev"
              placeholderTextColor={Colors.textSubtle}
              style={styles.input}
            />

            <Pressable
              onPress={handleSaveServer}
              disabled={testingServer}
              style={styles.primaryBtn}>
              {testingServer ? (
                <ActivityIndicator color={Colors.emeraldBg} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  Save &amp; Test Server Connection
                </Text>
              )}
            </Pressable>

            {health && (
              <Text style={styles.rowSub}>
                Live: {health.app} v{health.version} ({health.timestamp})
              </Text>
            )}
          </View>
        )}
      </ScrollView>

      {/* Add Envelope Modal */}
      <Modal
        visible={envModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEnvModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Set Category Cap</Text>
              <Pressable onPress={() => setEnvModalOpen(false)}>
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionSubLabel}>CYCLE (YYYY-MM)</Text>
            <TextInput
              value={envCycleKey}
              onChangeText={setEnvCycleKey}
              style={styles.input}
            />

            <Text style={styles.sectionSubLabel}>CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.presetRow}>
                {categories
                  .filter((c) => c.countsAsSpending)
                  .map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => setEnvCategoryId(c.id)}
                      style={[
                        styles.presetChip,
                        envCategoryId === c.id && styles.presetChipActive,
                      ]}>
                      <Text style={styles.presetChipText}>{c.name}</Text>
                    </Pressable>
                  ))}
              </View>
            </ScrollView>

            <Text style={styles.sectionSubLabel}>MONTHLY LIMIT (RANDS)</Text>
            <TextInput
              value={envLimitRands}
              onChangeText={setEnvLimitRands}
              keyboardType="numeric"
              style={styles.input}
            />

            <Text style={styles.sectionSubLabel}>WARNING THRESHOLD</Text>
            <View style={styles.presetRow}>
              {[70, 80, 90].map((pct) => (
                <Pressable
                  key={pct}
                  onPress={() => setEnvAlertPct(pct)}
                  style={[
                    styles.presetChip,
                    envAlertPct === pct && styles.presetChipActive,
                  ]}>
                  <Text style={styles.presetChipText}>{pct}%</Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={handleSaveEnvelope}
              disabled={savingEnv}
              style={styles.primaryBtn}>
              {savingEnv ? (
                <ActivityIndicator color={Colors.emeraldBg} />
              ) : (
                <Text style={styles.primaryBtnText}>Save Envelope</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Add Rule Modal */}
      <Modal
        visible={ruleModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setRuleModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>New Merchant Rule</Text>
              <Pressable onPress={() => setRuleModalOpen(false)}>
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionSubLabel}>TARGET CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.presetRow}>
                {categories.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setRuleCatId(c.id)}
                    style={[
                      styles.presetChip,
                      ruleCatId === c.id && styles.presetChipActive,
                    ]}>
                    <Text style={styles.presetChipText}>{c.name}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.sectionSubLabel}>MATCH FIELD</Text>
            <View style={styles.presetRow}>
              {MATCH_FIELDS.map((f) => (
                <Pressable
                  key={f}
                  onPress={() => setRuleField(f)}
                  style={[
                    styles.presetChip,
                    ruleField === f && styles.presetChipActive,
                  ]}>
                  <Text style={styles.presetChipText}>{f}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.sectionSubLabel}>MATCH TYPE</Text>
            <View style={styles.presetRow}>
              {MATCH_TYPES.map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setRuleType(t)}
                  style={[
                    styles.presetChip,
                    ruleType === t && styles.presetChipActive,
                  ]}>
                  <Text style={styles.presetChipText}>{t}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.sectionSubLabel}>PATTERN &amp; PRIORITY</Text>
            <View style={styles.ruleInputRow}>
              <TextInput
                value={rulePattern}
                onChangeText={setRulePattern}
                placeholder="e.g. UBER EATS"
                placeholderTextColor={Colors.textSubtle}
                autoCapitalize="none"
                style={[styles.input, styles.flexOne]}
              />
              <TextInput
                value={rulePriority}
                onChangeText={setRulePriority}
                keyboardType="numeric"
                placeholder="10"
                placeholderTextColor={Colors.textSubtle}
                style={[styles.input, { width: 64, textAlign: 'center' }]}
              />
            </View>

            <Pressable
              onPress={handleCreateRule}
              disabled={savingRule}
              style={styles.primaryBtn}>
              {savingRule ? (
                <ActivityIndicator color={Colors.emeraldBg} />
              ) : (
                <Text style={styles.primaryBtnText}>Create Rule</Text>
              )}
            </Pressable>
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
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  title: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
  },
  segmentBtnActive: {
    backgroundColor: Colors.emeraldBg,
  },
  segmentText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  segmentTextActive: {
    color: Colors.emeraldLight,
  },
  banner: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
  },
  bannerOk: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
  },
  bannerErr: {
    backgroundColor: Colors.redBg,
    borderColor: Colors.red,
  },
  bannerOkText: {
    color: Colors.emeraldLight,
    fontSize: 13,
    fontWeight: '600',
  },
  bannerErrText: {
    color: Colors.redLight,
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  flexOne: {
    flex: 1,
  },
  rowTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  rowSub: {
    color: Colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    backgroundColor: Colors.chipBg,
    borderRadius: 8,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    color: Colors.emeraldLight,
    fontSize: 16,
    fontWeight: '800',
  },
  dayValue: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '800',
    minWidth: 24,
    textAlign: 'center',
  },
  sectionSubLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  tierList: {
    gap: 8,
  },
  tierCard: {
    backgroundColor: Colors.cardElevated,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    gap: 3,
  },
  tierCardSelected: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
  },
  tierTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  tierPct: {
    color: Colors.emeraldLight,
    fontSize: 12,
    fontWeight: '700',
  },
  primaryBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: Colors.emeraldBg,
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: Colors.cardElevated,
    borderColor: Colors.emeraldBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: Colors.emeraldLight,
    fontSize: 13,
    fontWeight: '700',
  },
  smallPrimaryBtn: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  smallPrimaryText: {
    color: Colors.emeraldLight,
    fontSize: 12,
    fontWeight: '700',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.cardElevated,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  priorityBadge: {
    backgroundColor: Colors.chipBg,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  priorityText: {
    color: Colors.cyanLight,
    fontSize: 11,
    fontWeight: '800',
  },
  deleteBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  deleteBtnText: {
    color: Colors.redLight,
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    backgroundColor: Colors.cardElevated,
    color: Colors.text,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    backgroundColor: Colors.chipBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  presetChipActive: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
  },
  presetChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  ruleInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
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
});
