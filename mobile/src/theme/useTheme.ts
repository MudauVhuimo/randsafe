import { useColorScheme } from 'react-native';

export interface AppTheme {
  isDark: boolean;
  // iOS System Surfaces
  groupedBg: string;
  surface: string;
  surfaceSecondary: string;
  surfaceTertiary: string;
  separator: string;
  // iOS Label Hierarchy
  label: string;
  secondaryLabel: string;
  tertiaryLabel: string;
  // Signature Tint & Semantic System Colors (Zero violet/neon)
  tint: string;
  tintSoft: string;
  onTint: string;
  positive: string;
  positiveSoft: string;
  warning: string;
  warningSoft: string;
  destructive: string;
  destructiveSoft: string;
  blue: string;
  blueSoft: string;
  // Subtle elevation shadow for Light Mode grouped surfaces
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
  groupedBg: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceSecondary: '#E5E5EA',
  surfaceTertiary: '#EFEFF4',
  separator: 'rgba(60, 60, 67, 0.14)',

  label: '#000000',
  secondaryLabel: 'rgba(60, 60, 67, 0.65)',
  tertiaryLabel: 'rgba(60, 60, 67, 0.42)',

  tint: '#1B7F4B',
  tintSoft: 'rgba(27, 127, 75, 0.11)',
  onTint: '#FFFFFF',

  positive: '#248A3D',
  positiveSoft: 'rgba(36, 138, 61, 0.12)',

  warning: '#C97A00',
  warningSoft: 'rgba(255, 149, 0, 0.14)',

  destructive: '#D70015',
  destructiveSoft: 'rgba(255, 59, 48, 0.11)',

  blue: '#007AFF',
  blueSoft: 'rgba(0, 122, 255, 0.11)',

  cardShadow: {
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
};

export const DarkThemeColors: AppTheme = {
  isDark: true,
  groupedBg: '#000000',
  surface: '#1C1C1E',
  surfaceSecondary: '#2C2C2E',
  surfaceTertiary: '#3A3A3C',
  separator: 'rgba(84, 84, 88, 0.55)',

  label: '#FFFFFF',
  secondaryLabel: 'rgba(235, 235, 245, 0.65)',
  tertiaryLabel: 'rgba(235, 235, 245, 0.38)',

  tint: '#30D158',
  tintSoft: 'rgba(48, 209, 88, 0.15)',
  onTint: '#00210B',

  positive: '#30D158',
  positiveSoft: 'rgba(48, 209, 88, 0.15)',

  warning: '#FF9F0A',
  warningSoft: 'rgba(255, 159, 10, 0.16)',

  destructive: '#FF453A',
  destructiveSoft: 'rgba(255, 69, 58, 0.16)',

  blue: '#0A84FF',
  blueSoft: 'rgba(10, 132, 255, 0.16)',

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
