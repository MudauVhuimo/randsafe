import { useColorScheme } from 'react-native';

import {
  type BrandPalette,
  useAppConfig,
} from '@/src/context/AppConfigContext';

export interface AppTheme {
  isDark: boolean;
  palette: BrandPalette;
  // Pure Apple Neutral Surfaces
  groupedBg: string;
  surface: string;
  surfaceSecondary: string;
  surfaceTertiary: string;
  separator: string;
  // Clean White-Filled Liquid Glass Tokens
  glassTint: string;
  glassFallbackBg: string;
  glassBorder: string;
  // Deep Blue Hero Card Tokens
  heroBg: string;
  heroSurface: string;
  heroBorder: string;
  heroText: string;
  heroSecondary: string;
  heroAccent: string;
  heroTrack: string;
  // iOS Label Hierarchy
  label: string;
  secondaryLabel: string;
  tertiaryLabel: string;
  // Brand Palette Tint + Harmonious Accents
  tint: string;
  tintSoft: string;
  onTint: string;
  accentSoft: string;
  logoBg: string;
  // Semantic Status Colors
  positive: string;
  positiveSoft: string;
  warning: string;
  warningSoft: string;
  destructive: string;
  destructiveSoft: string;
  blue: string;
  blueSoft: string;
  cashTint: string;
  cashSoft: string;
  cardShadow: {
    shadowColor: string;
    shadowOpacity: number;
    shadowRadius: number;
    shadowOffset: { width: number; height: number };
    elevation: number;
  };
}

interface PaletteTokens {
  tint: string;
  tintSoft: string;
  onTint: string;
  accentSoft: string;
  logoBg: string;
  heroBg: string;
  heroSurface: string;
  heroBorder: string;
  heroAccent: string;
  blue: string;
  blueSoft: string;
  cashTint: string;
  cashSoft: string;
}

const LIGHT_PALETTES: Record<BrandPalette, PaletteTokens> = {
  nordic: {
    tint: '#2B5B84',
    tintSoft: 'rgba(43, 91, 132, 0.11)',
    onTint: '#FFFFFF',
    accentSoft: '#6EA3C7',
    logoBg: '#2B5B84',
    heroBg: '#1C3F60',
    heroSurface: 'rgba(255, 255, 255, 0.10)',
    heroBorder: 'rgba(255, 255, 255, 0.16)',
    heroAccent: '#90C8EE',
    blue: '#2B5B84',
    blueSoft: 'rgba(43, 91, 132, 0.11)',
    cashTint: '#5E81AC',
    cashSoft: 'rgba(94, 129, 172, 0.12)',
  },
  sapphire: {
    tint: '#007AFF',
    tintSoft: 'rgba(0, 122, 255, 0.11)',
    onTint: '#FFFFFF',
    accentSoft: '#5AC8FA',
    logoBg: '#007AFF',
    heroBg: '#0B2E58',
    heroSurface: 'rgba(255, 255, 255, 0.10)',
    heroBorder: 'rgba(255, 255, 255, 0.16)',
    heroAccent: '#7CC4FF',
    blue: '#007AFF',
    blueSoft: 'rgba(0, 122, 255, 0.11)',
    cashTint: '#32ADE6',
    cashSoft: 'rgba(50, 173, 230, 0.13)',
  },
  mono: {
    tint: '#007AFF',
    tintSoft: 'rgba(0, 122, 255, 0.10)',
    onTint: '#FFFFFF',
    accentSoft: '#8E8E93',
    logoBg: '#1C1C1E',
    heroBg: '#1C1C1E',
    heroSurface: 'rgba(255, 255, 255, 0.09)',
    heroBorder: 'rgba(255, 255, 255, 0.14)',
    heroAccent: '#64D2FF',
    blue: '#3A3A3C',
    blueSoft: 'rgba(60, 60, 67, 0.10)',
    cashTint: '#636366',
    cashSoft: 'rgba(99, 99, 102, 0.12)',
  },
};

const DARK_PALETTES: Record<BrandPalette, PaletteTokens> = {
  nordic: {
    tint: '#5FA8D3',
    tintSoft: 'rgba(95, 168, 211, 0.16)',
    onTint: '#061926',
    accentSoft: '#8EC5E4',
    logoBg: '#2B5B84',
    heroBg: '#152E46',
    heroSurface: 'rgba(255, 255, 255, 0.08)',
    heroBorder: 'rgba(142, 197, 228, 0.22)',
    heroAccent: '#8EC5E4',
    blue: '#5FA8D3',
    blueSoft: 'rgba(95, 168, 211, 0.16)',
    cashTint: '#81A1C1',
    cashSoft: 'rgba(129, 161, 193, 0.16)',
  },
  sapphire: {
    tint: '#0A84FF',
    tintSoft: 'rgba(10, 132, 255, 0.17)',
    onTint: '#FFFFFF',
    accentSoft: '#64D2FF',
    logoBg: '#0A84FF',
    heroBg: '#092444',
    heroSurface: 'rgba(255, 255, 255, 0.08)',
    heroBorder: 'rgba(100, 210, 255, 0.22)',
    heroAccent: '#64D2FF',
    blue: '#0A84FF',
    blueSoft: 'rgba(10, 132, 255, 0.17)',
    cashTint: '#64D2FF',
    cashSoft: 'rgba(100, 210, 255, 0.16)',
  },
  mono: {
    tint: '#0A84FF',
    tintSoft: 'rgba(10, 132, 255, 0.17)',
    onTint: '#FFFFFF',
    accentSoft: '#AEAEB2',
    logoBg: '#2C2C2E',
    heroBg: '#1C1C1E',
    heroSurface: 'rgba(255, 255, 255, 0.08)',
    heroBorder: 'rgba(255, 255, 255, 0.16)',
    heroAccent: '#64D2FF',
    blue: '#AEAEB2',
    blueSoft: 'rgba(174, 174, 178, 0.15)',
    cashTint: '#98989D',
    cashSoft: 'rgba(152, 152, 157, 0.16)',
  },
};

export function buildTheme(isDark: boolean, palette: BrandPalette): AppTheme {
  const p = isDark ? DARK_PALETTES[palette] : LIGHT_PALETTES[palette];

  if (isDark) {
    return {
      isDark: true,
      palette,
      groupedBg: '#000000',
      surface: '#1C1C1E',
      surfaceSecondary: '#2C2C2E',
      surfaceTertiary: '#3A3A3C',
      separator: 'rgba(84, 84, 88, 0.45)',

      glassTint: 'rgba(255, 255, 255, 0.16)',
      glassFallbackBg: 'rgba(255, 255, 255, 0.14)',
      glassBorder: 'rgba(255, 255, 255, 0.22)',

      heroBg: p.heroBg,
      heroSurface: p.heroSurface,
      heroBorder: p.heroBorder,
      heroText: '#FFFFFF',
      heroSecondary: 'rgba(255, 255, 255, 0.70)',
      heroAccent: p.heroAccent,
      heroTrack: 'rgba(255, 255, 255, 0.18)',

      label: '#FFFFFF',
      secondaryLabel: 'rgba(235, 235, 245, 0.65)',
      tertiaryLabel: 'rgba(235, 235, 245, 0.36)',

      tint: p.tint,
      tintSoft: p.tintSoft,
      onTint: p.onTint,
      accentSoft: p.accentSoft,
      logoBg: p.logoBg,

      positive: '#30D158',
      positiveSoft: 'rgba(48, 209, 88, 0.16)',

      warning: '#FF9F0A',
      warningSoft: 'rgba(255, 159, 10, 0.16)',

      destructive: '#FF453A',
      destructiveSoft: 'rgba(255, 69, 58, 0.16)',

      blue: p.blue,
      blueSoft: p.blueSoft,
      cashTint: p.cashTint,
      cashSoft: p.cashSoft,

      cardShadow: {
        shadowColor: '#000000',
        shadowOpacity: 0,
        shadowRadius: 0,
        shadowOffset: { width: 0, height: 0 },
        elevation: 0,
      },
    };
  }

  return {
    isDark: false,
    palette,
    groupedBg: '#F2F2F7',
    surface: '#FFFFFF',
    surfaceSecondary: '#E5E5EA',
    surfaceTertiary: '#F2F2F7',
    separator: 'rgba(60, 60, 67, 0.14)',

    glassTint: 'rgba(255, 255, 255, 0.88)',
    glassFallbackBg: '#FFFFFF',
    glassBorder: 'rgba(255, 255, 255, 0.92)',

    heroBg: p.heroBg,
    heroSurface: p.heroSurface,
    heroBorder: p.heroBorder,
    heroText: '#FFFFFF',
    heroSecondary: 'rgba(255, 255, 255, 0.72)',
    heroAccent: p.heroAccent,
    heroTrack: 'rgba(255, 255, 255, 0.20)',

    label: '#1C1C1E',
    secondaryLabel: 'rgba(60, 60, 67, 0.65)',
    tertiaryLabel: 'rgba(60, 60, 67, 0.36)',

    tint: p.tint,
    tintSoft: p.tintSoft,
    onTint: p.onTint,
    accentSoft: p.accentSoft,
    logoBg: p.logoBg,

    positive: '#248A3D',
    positiveSoft: 'rgba(36, 138, 61, 0.11)',

    warning: '#C97A00',
    warningSoft: 'rgba(255, 149, 0, 0.13)',

    destructive: '#D70015',
    destructiveSoft: 'rgba(215, 0, 21, 0.10)',

    blue: p.blue,
    blueSoft: p.blueSoft,
    cashTint: p.cashTint,
    cashSoft: p.cashSoft,

    cardShadow: {
      shadowColor: '#000000',
      shadowOpacity: 0.045,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
  };
}

export function useTheme(): AppTheme {
  const scheme = useColorScheme();
  const { palette } = useAppConfig();
  return buildTheme(scheme === 'dark', palette);
}
