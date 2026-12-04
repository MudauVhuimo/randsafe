import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { checkHealth } from '@/src/api/client';
import type { HealthResponse } from '@/src/api/types';
import { useAppConfig } from '@/src/context/AppConfigContext';
import { Colors } from '@/src/theme/colors';

const PRESETS = [
  { label: 'Wi-Fi LAN', url: 'http://10.17.219.44:8080' },
  { label: 'Tailscale', url: 'http://100.94.91.112:8080' },
  { label: 'Localhost', url: 'http://localhost:8080' },
];

export default function SettingsScreen() {
  const { serverUrl, apiKey, setServerConfig } = useAppConfig();
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [keyInput, setKeyInput] = useState(apiKey);
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(serverUrl);
    setKeyInput(apiKey);
  }, [serverUrl, apiKey]);

  async function handleSaveAndTest() {
    setTesting(true);
    setError(null);
    setSavedMsg(null);
    setHealth(null);
    try {
      await setServerConfig(urlInput, keyInput);
      const res = await checkHealth(urlInput, keyInput);
      setHealth(res);
      setSavedMsg('Saved and verified server connection.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reach Randsafe API'
      );
    } finally {
      setTesting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Settings</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Spring Boot Server Connection</Text>
          <Text style={styles.label}>API Base URL</Text>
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

          <Text style={styles.label}>Optional API Key (X-API-Key)</Text>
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
            onPress={handleSaveAndTest}
            disabled={testing}
            style={styles.primaryBtn}>
            {testing ? (
              <ActivityIndicator color={Colors.emeraldBg} />
            ) : (
              <Text style={styles.primaryBtnText}>
                Save & Test Server Connection
              </Text>
            )}
          </Pressable>

          {health && (
            <View style={styles.okBox}>
              <Text style={styles.okTitle}>
                {savedMsg ?? 'Connected'} ({health.app} v{health.version})
              </Text>
              <Text style={styles.metaText}>{health.timestamp}</Text>
            </View>
          )}

          {error && (
            <View style={styles.errBox}>
              <Text style={styles.errTitle}>Connection Failed</Text>
              <Text style={styles.metaText}>{error}</Text>
            </View>
          )}
        </View>
      </ScrollView>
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
  },
  title: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '800',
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
  label: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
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
  },
  presetChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  primaryBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: Colors.emeraldBg,
    fontSize: 14,
    fontWeight: '800',
  },
  okBox: {
    backgroundColor: Colors.emeraldBg,
    borderColor: Colors.emerald,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  okTitle: {
    color: Colors.emeraldLight,
    fontSize: 13,
    fontWeight: '700',
  },
  errBox: {
    backgroundColor: Colors.redBg,
    borderColor: Colors.red,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  errTitle: {
    color: Colors.redLight,
    fontSize: 13,
    fontWeight: '700',
  },
  metaText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
});
