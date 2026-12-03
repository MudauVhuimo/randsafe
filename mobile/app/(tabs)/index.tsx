import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  checkHealth,
  DEFAULT_API_BASE_URL,
  type HealthResponse,
} from '@/src/api/client';

type ConnectionState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'connected'; data: HealthResponse }
  | { kind: 'error'; message: string };

const PRESETS = [
  { label: 'Wi-Fi LAN', url: 'http://10.17.219.44:8080' },
  { label: 'Tailscale', url: 'http://100.94.91.112:8080' },
  { label: 'Localhost', url: 'http://localhost:8080' },
];

export default function HomeSmokeTestScreen() {
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_BASE_URL);
  const [state, setState] = useState<ConnectionState>({ kind: 'idle' });

  async function handlePing() {
    setState({ kind: 'loading' });
    try {
      const data = await checkHealth(serverUrl);
      setState({ kind: 'connected', data });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Randsafe API';
      setState({ kind: 'error', message });
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>MILESTONE 0 • CONNECTIVITY CHECK</Text>
        </View>

        <Text style={styles.title}>Randsafe</Text>
        <Text style={styles.subtitle}>
          Ring-fence your savings. Know what is truly safe to spend.
        </Text>

        <View style={styles.card}>
          <Text style={styles.label}>Spring Boot API URL</Text>
          <TextInput
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://10.x.x.x:8080"
            placeholderTextColor="#64748B"
            style={styles.input}
          />

          <View style={styles.presetRow}>
            {PRESETS.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() => setServerUrl(preset.url)}
                style={styles.presetChip}>
                <Text style={styles.presetChipText}>{preset.label}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={handlePing}
            disabled={state.kind === 'loading'}
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
            ]}>
            {state.kind === 'loading' ? (
              <ActivityIndicator color="#052E16" />
            ) : (
              <Text style={styles.buttonText}>Test Server Connection</Text>
            )}
          </Pressable>

          {state.kind === 'connected' && (
            <View style={[styles.statusBox, styles.statusOk]}>
              <Text style={styles.statusOkTitle}>
                Connected to {state.data.app} v{state.data.version}
              </Text>
              <Text style={styles.statusMeta}>
                Status: {state.data.status.toUpperCase()} • {state.data.timestamp}
              </Text>
            </View>
          )}

          {state.kind === 'error' && (
            <View style={[styles.statusBox, styles.statusErr]}>
              <Text style={styles.statusErrTitle}>Connection failed</Text>
              <Text style={styles.statusMeta}>{state.message}</Text>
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
    backgroundColor: '#0B1120',
  },
  container: {
    padding: 20,
    gap: 14,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#132A2E',
    borderColor: '#10B981',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  badgeText: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#111827',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 12,
  },
  label: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    backgroundColor: '#1E293B',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  presetChipText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: '#052E16',
    fontSize: 15,
    fontWeight: '700',
  },
  statusBox: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    gap: 4,
  },
  statusOk: {
    backgroundColor: '#052E16',
    borderColor: '#10B981',
  },
  statusErr: {
    backgroundColor: '#450A0A',
    borderColor: '#EF4444',
  },
  statusOkTitle: {
    color: '#6EE7B7',
    fontSize: 14,
    fontWeight: '700',
  },
  statusErrTitle: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '700',
  },
  statusMeta: {
    color: '#CBD5E1',
    fontSize: 12,
  },
});
