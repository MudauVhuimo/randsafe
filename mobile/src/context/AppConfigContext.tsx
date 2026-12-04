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
  normalizeBaseUrl,
} from '@/src/api/client';

export type BrandPalette = 'nordic' | 'sapphire' | 'mono';
export type HeroStyle = 'card' | 'deepBlue' | 'borderless';

const STORAGE_KEY_URL = 'randsafe.serverUrl';
const STORAGE_KEY_API_KEY = 'randsafe.apiKey';
const STORAGE_KEY_PALETTE = 'randsafe.palette';
const STORAGE_KEY_HERO_STYLE = 'randsafe.heroStyle';

interface AppConfigContextValue {
  serverUrl: string;
  apiKey: string;
  apiConfig: ApiConfig;
  palette: BrandPalette;
  heroStyle: HeroStyle;
  isHydrated: boolean;
  dataVersion: number;
  setServerConfig: (url: string, key: string) => Promise<void>;
  setPalette: (next: BrandPalette) => Promise<void>;
  setHeroStyle: (next: HeroStyle) => Promise<void>;
  bumpDataVersion: () => void;
}

const AppConfigContext = createContext<AppConfigContextValue | null>(null);

function isValidPalette(v: string | null): v is BrandPalette {
  return v === 'nordic' || v === 'sapphire' || v === 'mono';
}

function isValidHeroStyle(v: string | null): v is HeroStyle {
  return v === 'card' || v === 'deepBlue' || v === 'borderless';
}

export function AppConfigProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_BASE_URL);
  const [apiKey, setApiKey] = useState('');
  const [palette, setPaletteState] = useState<BrandPalette>('nordic');
  const [heroStyle, setHeroStyleState] = useState<HeroStyle>('card');
  const [isHydrated, setIsHydrated] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedUrl, savedKey, savedPalette, savedHero] = await Promise.all(
          [
            AsyncStorage.getItem(STORAGE_KEY_URL),
            AsyncStorage.getItem(STORAGE_KEY_API_KEY),
            AsyncStorage.getItem(STORAGE_KEY_PALETTE),
            AsyncStorage.getItem(STORAGE_KEY_HERO_STYLE),
          ]
        );
        if (!mounted) return;
        if (savedUrl && savedUrl.trim().length > 0) {
          setServerUrl(normalizeBaseUrl(savedUrl));
        }
        if (savedKey != null) {
          setApiKey(savedKey);
        }
        if (isValidPalette(savedPalette)) {
          setPaletteState(savedPalette);
        }
        if (isValidHeroStyle(savedHero)) {
          setHeroStyleState(savedHero);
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

  const setPalette = useCallback(async (next: BrandPalette) => {
    setPaletteState(next);
    await AsyncStorage.setItem(STORAGE_KEY_PALETTE, next);
  }, []);

  const setHeroStyle = useCallback(async (next: HeroStyle) => {
    setHeroStyleState(next);
    await AsyncStorage.setItem(STORAGE_KEY_HERO_STYLE, next);
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const value = useMemo<AppConfigContextValue>(
    () => ({
      serverUrl,
      apiKey,
      apiConfig: { baseUrl: serverUrl, apiKey },
      palette,
      heroStyle,
      isHydrated,
      dataVersion,
      setServerConfig,
      setPalette,
      setHeroStyle,
      bumpDataVersion,
    }),
    [
      serverUrl,
      apiKey,
      palette,
      heroStyle,
      isHydrated,
      dataVersion,
      setServerConfig,
      setPalette,
      setHeroStyle,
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
