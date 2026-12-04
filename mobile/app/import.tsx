import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  aiOrganiseCategories,
  listImports,
  uploadCapitecCsv,
} from '@/src/api/client';
import type {
  AiOrganiseResponse,
  ImportSummaryResponse,
} from '@/src/api/types';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSuccess,
  IconBadge,
  PrimaryButton,
  SectionFooter,
  SectionHeader,
  SheetHeader,
} from '@/src/components/AppleUI';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import { formatDateTime, formatZar } from '@/src/utils/format';

export default function ImportModalScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { apiConfig, isHydrated, dataVersion, bumpDataVersion } =
    useAppConfig();

  const [history, setHistory] = useState<ImportSummaryResponse[]>([]);
  const [lastResult, setLastResult] = useState<ImportSummaryResponse | null>(
    null
  );
  const [aiResult, setAiResult] = useState<AiOrganiseResponse | null>(null);
  const [uploading, setUploading] = useState(false);
  const [organising, setOrganising] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(
    async (isPull = false) => {
      if (!isHydrated) return;
      if (isPull) setRefreshing(true);
      try {
        const items = await listImports(apiConfig);
        setHistory(items);
      } catch (err) {
        if (!lastResult) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to fetch import history'
          );
        }
      } finally {
        setRefreshing(false);
      }
    },
    [apiConfig, isHydrated, lastResult]
  );

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, dataVersion]);

  async function handlePickAndUpload() {
    setError(null);
    setAiResult(null);
    try {
      const pick = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'text/comma-separated-values',
          'public.comma-separated-values-text',
          '*/*',
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (pick.canceled || !pick.assets || pick.assets.length === 0) {
        return;
      }

      const asset = pick.assets[0];
      setUploading(true);
      const summary = await uploadCapitecCsv(apiConfig, {
        uri: asset.uri,
        name: asset.name ?? 'capitec_statement.csv',
        mimeType: asset.mimeType,
        webFile: asset.file,
      });

      setLastResult(summary);
      hapticSuccess();
      bumpDataVersion();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to import CSV file'
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleAiOrganise() {
    setOrganising(true);
    setError(null);
    try {
      const res = await aiOrganiseCategories(apiConfig);
      setAiResult(res);
      hapticSuccess();
      bumpDataVersion();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to organise categories'
      );
    } finally {
      setOrganising(false);
    }
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.groupedBg }]}
      edges={['top', 'bottom']}>
      <SheetHeader
        title="Import Statement"
        onCancel={() => router.back()}
        onDone={() => router.back()}
        doneLabel="Done"
      />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadHistory(true)}
            tintColor={theme.tint}
          />
        }>
        <GroupedCard style={styles.heroCard}>
          <IconBadge
            name={{
              ios: 'doc.badge.arrow.up',
              android: 'cloud_upload',
              web: 'cloud_upload',
            }}
            color={theme.tint}
            backgroundColor={theme.tintSoft}
            size={48}
            iconSize={22}
            round
          />
          <Text style={[styles.cardHeading, { color: theme.label }]}>
            Capitec CSV statement
          </Text>
          <Text style={[styles.bodyText, { color: theme.secondaryLabel }]}>
            Export your Capitec CSV to Files and select it here. Your available
            balance is calculated immediately, duplicates are skipped, and
            settled purchases replace pending holds.
          </Text>
          <View style={styles.btnWrap}>
            <PrimaryButton
              label="Choose Capitec CSV"
              onPress={handlePickAndUpload}
              loading={uploading}
            />
          </View>
        </GroupedCard>

        {error && (
          <GroupedCard style={styles.errorRow}>
            <IconBadge
              name={{
                ios: 'exclamationmark.triangle.fill',
                android: 'warning',
                web: 'warning',
              }}
              color={theme.destructive}
              backgroundColor={theme.destructiveSoft}
              round
            />
            <View style={styles.flexOne}>
              <Text style={[styles.rowTitle, { color: theme.destructive }]}>
                Import failed
              </Text>
              <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
                {error}
              </Text>
            </View>
          </GroupedCard>
        )}

        {/* Instant Available Balance + Import Summary */}
        {lastResult && (
          <>
            <SectionHeader title="Calculated balance" compact />
            <GroupedCard>
              <View style={styles.balanceHero}>
                <Text
                  style={[styles.footnote, { color: theme.secondaryLabel }]}>
                  Available balance
                </Text>
                <Text
                  style={[
                    styles.balanceAmount,
                    styles.tabular,
                    { color: theme.label },
                  ]}>
                  {formatZar(lastResult.availableBalanceCents)}
                </Text>
                <Text
                  style={[
                    styles.footnote,
                    styles.tabular,
                    { color: theme.secondaryLabel },
                  ]}>
                  Settled {formatZar(lastResult.settledBalanceCents)}
                  {lastResult.pendingHoldsCents > 0
                    ? ` minus ${formatZar(lastResult.pendingHoldsCents)} pending holds`
                    : ' · no pending holds'}
                </Text>
              </View>
              <HairlineSeparator insetLeft={16} />
              <SummaryRow
                label="New transactions"
                value={String(lastResult.importedRows)}
                valueColor={theme.tint}
              />
              <HairlineSeparator insetLeft={16} />
              <SummaryRow
                label="Pending settled"
                value={String(lastResult.reconciledPendingRows)}
                valueColor={theme.blue}
              />
              <HairlineSeparator insetLeft={16} />
              <SummaryRow
                label="Duplicates skipped"
                value={String(lastResult.duplicateRows)}
                valueColor={theme.secondaryLabel}
              />
              <HairlineSeparator insetLeft={16} />
              <SummaryRow
                label="Zero-amount ignored"
                value={String(lastResult.skippedZeroAmountRows)}
                valueColor={theme.secondaryLabel}
              />
            </GroupedCard>

            <PrimaryButton
              label="Organise categories with AI"
              tone="secondary"
              onPress={handleAiOrganise}
              loading={organising}
            />
            <SectionFooter text="Batches unique merchant names in one free-tier request. Manually edited transactions stay locked." />
          </>
        )}

        {aiResult && (
          <>
            <SectionHeader title="AI category clean-up" compact />
            <GroupedCard>
              <SummaryRow
                label="Merchants reviewed"
                value={String(aiResult.merchantsAnalysed)}
                valueColor={theme.label}
              />
              <HairlineSeparator insetLeft={16} />
              <SummaryRow
                label="Rules created"
                value={String(aiResult.rulesCreated)}
                valueColor={theme.tint}
              />
              <HairlineSeparator insetLeft={16} />
              <SummaryRow
                label="Transactions updated"
                value={String(aiResult.transactionsUpdated)}
                valueColor={theme.blue}
              />
              {aiResult.changes.slice(0, 8).map((c, idx) => (
                <React.Fragment key={`${c.merchant}-${idx}`}>
                  <HairlineSeparator insetLeft={16} />
                  <View style={styles.changeRow}>
                    <Text
                      style={[styles.rowTitle, { color: theme.label }]}
                      numberOfLines={1}>
                      {c.merchant}
                    </Text>
                    <Text
                      style={[styles.footnote, { color: theme.secondaryLabel }]}>
                      {c.categoryName} · {c.matchingTransactions}x
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </GroupedCard>
          </>
        )}

        <SectionHeader title="Recent imports" compact />
        <GroupedCard>
          {history.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Text
                style={[styles.subheadline, { color: theme.secondaryLabel }]}>
                No statements imported yet.
              </Text>
            </View>
          ) : (
            history.map((item, idx) => (
              <React.Fragment key={item.batchId}>
                {idx > 0 && <HairlineSeparator insetLeft={60} />}
                <View style={styles.historyRow}>
                  <IconBadge
                    name={{
                      ios: 'doc.text',
                      android: 'upload_file',
                      web: 'upload_file',
                    }}
                    color={theme.secondaryLabel}
                    backgroundColor={theme.surfaceSecondary}
                  />
                  <View style={styles.flexOne}>
                    <View style={styles.historyTop}>
                      <Text
                        style={[styles.rowTitle, { color: theme.label }]}
                        numberOfLines={1}>
                        {item.filename}
                      </Text>
                      <Text
                        style={[
                          styles.caption,
                          { color: theme.tertiaryLabel },
                        ]}>
                        {formatDateTime(item.importedAt)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.footnote,
                        styles.tabular,
                        { color: theme.secondaryLabel },
                      ]}>
                      {item.importedRows} new · {item.reconciledPendingRows}{' '}
                      reconciled · {item.duplicateRows} duplicates
                    </Text>
                  </View>
                </View>
              </React.Fragment>
            ))
          )}
        </GroupedCard>
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, { color: theme.secondaryLabel }]}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        style={[styles.summaryValue, styles.tabular, { color: valueColor }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  heroCard: {
    padding: 20,
    gap: 10,
  },
  cardHeading: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.35,
    marginTop: 4,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 21,
  },
  btnWrap: {
    marginTop: 6,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  balanceHero: {
    padding: 18,
    gap: 4,
  },
  balanceAmount: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    minHeight: 46,
    gap: 12,
  },
  summaryLabel: {
    fontSize: 15,
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  changeRow: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 2,
  },
  emptyHistory: {
    padding: 18,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 60,
    gap: 12,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
    flex: 1,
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
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
