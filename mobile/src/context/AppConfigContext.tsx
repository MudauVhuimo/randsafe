import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  type ApiConfig,
  DEFAULT_API_BASE_URL,
  detectMetroApiUrl,
  normalizeBaseUrl,
} from '@/src/api/client';

const STORAGE_KEY_URL = 'randsafe.serverUrl';
const STORAGE_KEY_API_KEY = 'randsafe.apiKey';
const STORAGE_KEY_DISPLAY_NAME = 'randsafe.displayName';

interface AppConfigContextValue {
  serverUrl: string;
  apiKey: string;
  displayName: string;
  apiConfig: ApiConfig;
  isHydrated: boolean;
  dataVersion: number;
  setServerConfig: (url: string, key: string) => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
  bumpDataVersion: () => void;
}

const AppConfigContext = createContext<AppConfigContextValue | null>(null);

export function AppConfigProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_BASE_URL);
  const [apiKey, setApiKey] = useState('');
  const [displayName, setDisplayNameState] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedUrl, savedKey, savedName] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY_URL),
          AsyncStorage.getItem(STORAGE_KEY_API_KEY),
          AsyncStorage.getItem(STORAGE_KEY_DISPLAY_NAME),
        ]);
        if (!mounted) return;
        if (savedUrl && savedUrl.trim().length > 0) {
          const cleanSaved = normalizeBaseUrl(savedUrl);
          const metroUrl = detectMetroApiUrl();
          // If the saved URL was a stale LAN Wi-Fi IP (10.x / 192.168.x) and Expo Metro is live
          // on a new Wi-Fi IP, auto-switch so changing Wi-Fi networks never breaks the app.
          const isLanIp = /^http:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
            cleanSaved
          );
          if (isLanIp && metroUrl && metroUrl !== cleanSaved) {
            setServerUrl(metroUrl);
          } else {
            setServerUrl(cleanSaved);
          }
        }
        if (savedKey != null) {
          setApiKey(savedKey);
        }
        if (savedName != null) {
          setDisplayNameState(savedName);
        }
      } finally {
        if (mounted) setIsHydrated(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const setServerConfig = useCallback(async (url: string, key: string) => {
    const cleanUrl = normalizeBaseUrl(url) || DEFAULT_API_BASE_URL;
    const cleanKey = key.trim();
    setServerUrl(cleanUrl);
    setApiKey(cleanKey);
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEY_URL, cleanUrl),
      AsyncStorage.setItem(STORAGE_KEY_API_KEY, cleanKey),
    ]);
    setDataVersion((v) => v + 1);
  }, []);

  const setDisplayName = useCallback(async (name: string) => {
    const clean = name.trim();
    setDisplayNameState(clean);
    await AsyncStorage.setItem(STORAGE_KEY_DISPLAY_NAME, clean);
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const value = useMemo<AppConfigContextValue>(
    () => ({
      serverUrl,
      apiKey,
      displayName,
      apiConfig: { baseUrl: serverUrl, apiKey },
      isHydrated,
      dataVersion,
      setServerConfig,
      setDisplayName,
      bumpDataVersion,
    }),
    [
      serverUrl,
      apiKey,
      displayName,
      isHydrated,
      dataVersion,
      setServerConfig,
      setDisplayName,
      bumpDataVersion,
    ]
  );

  return (
    <AppConfigContext.Provider value={value}>
      {children}
    </AppConfigContext.Provider>
  );
}

export function useAppConfig(): AppConfigContextValue {
  const ctx = useContext(AppConfigContext);
  if (!ctx) {
    throw new Error('useAppConfig must be used inside AppConfigProvider');
  }
  return ctx;
}
