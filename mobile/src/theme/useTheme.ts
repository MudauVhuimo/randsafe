import { useColorScheme } from 'react-native';

export interface AppTheme {
  isDark: boolean;
  // Randsafe Adaptive Apple Surfaces
  groupedBg: string;
  surface: string;
  surfaceSecondary: string;
  surfaceTertiary: string;
  separator: string;
  // Bespoke Randsafe Vault Card (Signature Brand Artifact)
  vaultBg: string;
  vaultSurface: string;
  vaultBorder: string;
  vaultText: string;
  vaultSecondary: string;
  vaultGold: string;
  vaultTrack: string;
  // iOS Label Hierarchy
  label: string;
  secondaryLabel: string;
  tertiaryLabel: string;
  // Reserve Pine Signature Tint + Semantic System Colors
  tint: string;
  tintSoft: string;
  onTint: string;
  gold: string;
  goldSoft: string;
  positive: string;
  positiveSoft: string;
  warning: string;
  warningSoft: string;
  destructive: string;
  destructiveSoft: string;
  blue: string;
  blueSoft: string;
  cardShadow: {
    shadowColor: string;
    shadowOpacity: number;
    shadowRadius: number;
    shadowOffset: { width: number; height: number };
    elevation: number;
  };
}

export const LightThemeColors: AppTheme = {
  isDark: false,
  groupedBg: '#F4F5F2',
  surface: '#FFFFFF',
  surfaceSecondary: '#E7E9E4',
  surfaceTertiary: '#EFF1EC',
  separator: 'rgba(28, 36, 31, 0.11)',

  vaultBg: '#0E3427',
  vaultSurface: 'rgba(255, 255, 255, 0.08)',
  vaultBorder: 'rgba(216, 179, 102, 0.30)',
  vaultText: '#F7F8F5',
  vaultSecondary: 'rgba(247, 248, 245, 0.68)',
  vaultGold: '#E1BD6E',
  vaultTrack: 'rgba(255, 255, 255, 0.16)',

  label: '#111613',
  secondaryLabel: 'rgba(17, 22, 19, 0.62)',
  tertiaryLabel: 'rgba(17, 22, 19, 0.40)',

  tint: '#0F5C40',
  tintSoft: 'rgba(15, 92, 64, 0.10)',
  onTint: '#FFFFFF',

  gold: '#A67B28',
  goldSoft: 'rgba(166, 123, 40, 0.12)',

  positive: '#177A48',
  positiveSoft: 'rgba(23, 122, 72, 0.11)',

  warning: '#B96B00',
  warningSoft: 'rgba(217, 119, 6, 0.13)',

  destructive: '#C8232C',
  destructiveSoft: 'rgba(200, 35, 44, 0.10)',

  blue: '#1E6091',
  blueSoft: 'rgba(30, 96, 145, 0.11)',

  cardShadow: {
    shadowColor: '#0E241C',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
};

export const DarkThemeColors: AppTheme = {
  isDark: true,
  groupedBg: '#000000',
  surface: '#161917',
  surfaceSecondary: '#242926',
  surfaceTertiary: '#2E3430',
  separator: 'rgba(218, 232, 223, 0.14)',

  vaultBg: '#0D261D',
  vaultSurface: 'rgba(255, 255, 255, 0.06)',
  vaultBorder: 'rgba(225, 189, 110, 0.28)',
  vaultText: '#F6F8F6',
  vaultSecondary: 'rgba(246, 248, 246, 0.66)',
  vaultGold: '#E4C072',
  vaultTrack: 'rgba(255, 255, 255, 0.14)',

  label: '#F5F7F5',
  secondaryLabel: 'rgba(235, 242, 237, 0.64)',
  tertiaryLabel: 'rgba(235, 242, 237, 0.38)',

  tint: '#34D17A',
  tintSoft: 'rgba(52, 209, 122, 0.15)',
  onTint: '#042212',

  gold: '#E4C072',
  goldSoft: 'rgba(228, 192, 114, 0.15)',

  positive: '#34D17A',
  positiveSoft: 'rgba(52, 209, 122, 0.15)',

  warning: '#FFAC33',
  warningSoft: 'rgba(255, 172, 51, 0.16)',

  destructive: '#FF5A52',
  destructiveSoft: 'rgba(255, 90, 82, 0.16)',

  blue: '#4EA3E8',
  blueSoft: 'rgba(78, 163, 232, 0.16)',

  cardShadow: {
    shadowColor: '#000000',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
};

export function useTheme(): AppTheme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? DarkThemeColors : LightThemeColors;
}
