import * as DocumentPicker from 'expo-document-picker';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { listImports, uploadCapitecCsv } from '@/src/api/client';
import type { ImportSummaryResponse } from '@/src/api/types';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { Colors } from '@/src/theme/colors';
import { formatDateTime } from '@/src/utils/format';

export default function ImportScreen() {
  const { apiConfig, isHydrated, dataVersion, bumpDataVersion } = useAppConfig();

  const [history, setHistory] = useState<ImportSummaryResponse[]>([]);
  const [lastResult, setLastResult] = useState<ImportSummaryResponse | null>(
    null
  );
  const [uploading, setUploading] = useState(false);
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
      });

      setLastResult(summary);
      bumpDataVersion();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to import CSV file'
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadHistory(true)}
            tintColor={Colors.emerald}
          />
        }>
        <Text style={styles.title}>Import Statement</Text>
        <Text style={styles.subtitle}>
          Upload your Capitec CSV anytime — duplicates are skipped automatically
          and settled swipes upgrade matching pending rows.
        </Text>

        {/* How to export guide */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Capitec Weekly Check-In</Text>
          <Text style={styles.stepText}>
            1. Open Capitec Online / App → Transaction History → Export CSV.
          </Text>
          <Text style={styles.stepText}>
            2. Save the `.csv` file to iPhone Files.
          </Text>
          <Text style={styles.stepText}>
            3. Tap the button below to sync & update your Safe-to-Spend.
          </Text>

          <Pressable
            onPress={handlePickAndUpload}
            disabled={uploading}
            style={({ pressed }) => [
              styles.uploadBtn,
              pressed && styles.btnPressed,
            ]}>
            {uploading ? (
              <ActivityIndicator color={Colors.emeraldBg} />
            ) : (
              <Text style={styles.uploadBtnText}>Select Capitec CSV File</Text>
            )}
          </Pressable>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Import Failed</Text>
            <Text style={styles.errorBody}>{error}</Text>
          </View>
        )}

        {/* Latest Upload Result */}
        {lastResult && (
          <View style={styles.successBox}>
            <Text style={styles.successTitle}>
              Synced: {lastResult.filename}
            </Text>
            <View style={styles.summaryGrid}>
              <MetricChip
                label="Imported"
                value={String(lastResult.importedRows)}
                color={Colors.emeraldLight}
              />
              <MetricChip
                label="Pending Reconciled"
                value={String(lastResult.reconciledPendingRows)}
                color={Colors.cyanLight}
              />
              <MetricChip
                label="Duplicates Skipped"
                value={String(lastResult.duplicateRows)}
                color={Colors.textSecondary}
              />
              <MetricChip
                label="Zero-Amt Ignored"
                value={String(lastResult.skippedZeroAmountRows)}
                color={Colors.amberLight}
              />
            </View>
          </View>
        )}

        {/* History */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Import History</Text>
          {history.length === 0 ? (
            <Text style={styles.mutedText}>No statements imported yet.</Text>
          ) : (
            history.map((item) => (
              <View key={item.batchId} style={styles.historyRow}>
                <View style={styles.historyTop}>
                  <Text style={styles.historyFilename} numberOfLines={1}>
                    {item.filename}
                  </Text>
                  <Text style={styles.historyDate}>
                    {formatDateTime(item.importedAt)}
                  </Text>
                </View>
                <Text style={styles.historyMeta}>
                  {item.importedRows} new • {item.reconciledPendingRows}{' '}
                  reconciled • {item.duplicateRows} duplicates •{' '}
                  {item.totalRows} rows
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function MetricChip({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={styles.metricTile}>
      <Text style={[styles.metricValue, { color }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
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
    paddingBottom: 28,
  },
  title: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: Colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  stepText: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  uploadBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  btnPressed: {
    opacity: 0.85,
  },
  uploadBtnText: {
    color: Colors.emeraldBg,
    fontSize: 15,
    fontWeight: '800',
  },
  errorBox: {
    backgroundColor: Colors.redBg,
    borderColor: Colors.red,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  errorTitle: {
    color: Colors.redLight,
    fontSize: 14,
    fontWeight: '700',
  },
  errorBody: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  successBox: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  successTitle: {
    color: Colors.emeraldLight,
    fontSize: 15,
    fontWeight: '700',
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricTile: {
    width: '48.5%',
    backgroundColor: Colors.cardElevated,
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  metricValue: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  historyRow: {
    backgroundColor: Colors.cardElevated,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  historyFilename: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  historyDate: {
    color: Colors.textSubtle,
    fontSize: 11,
  },
  historyMeta: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  mutedText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
});
