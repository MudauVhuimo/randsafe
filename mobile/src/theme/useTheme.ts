import { useColorScheme } from 'react-native';

export interface AppTheme {
  isDark: boolean;
  // Pure Apple Neutral Surfaces
  groupedBg: string;
  surface: string;
  surfaceSecondary: string;
  surfaceTertiary: string;
  separator: string;
  // Liquid Glass — translucent glass with crisp pure white (#FFFFFF) content
  glassContent: string;
  glassTintLight: string;
  glassFallbackBg: string;
  glassBorder: string;
  // Typography Hierarchy
  label: string;
  secondaryLabel: string;
  tertiaryLabel: string;
  // Nordic Steel Signature Accent
  tint: string;
  tintSoft: string;
  onTint: string;
  accentSoft: string;
  logoBg: string;
  // Desaturated Semantic Status Colors (Zero neon AI defaults)
  positive: string;
  positiveSoft: string;
  warning: string;
  warningSoft: string;
  destructive: string;
  destructiveSoft: string;
  cardShadow: {
    shadowColor: string;
    shadowOpacity: number;
    shadowRadius: number;
    shadowOffset: { width: number; height: number };
    elevation: number;
  };
}

export const LightNordicTheme: AppTheme = {
  isDark: false,
  groupedBg: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceSecondary: '#E5E5EA',
  surfaceTertiary: '#F5F5F7',
  separator: 'rgba(60, 60, 67, 0.12)',

  // Light mode frosted dark-Nordic glass so pure #FFFFFF text & icons inside Liquid Glass stay razor-crisp
  glassContent: '#FFFFFF',
  glassTintLight: 'rgba(28, 63, 96, 0.88)',
  glassFallbackBg: 'rgba(28, 63, 96, 0.90)',
  glassBorder: 'rgba(255, 255, 255, 0.22)',

  label: '#1C1C1E',
  secondaryLabel: 'rgba(60, 60, 67, 0.62)',
  tertiaryLabel: 'rgba(60, 60, 67, 0.36)',

  tint: '#2B5B84',
  tintSoft: 'rgba(43, 91, 132, 0.10)',
  onTint: '#FFFFFF',
  accentSoft: '#6EA3C7',
  logoBg: '#2B5B84',

  positive: '#248A3D',
  positiveSoft: 'rgba(36, 138, 61, 0.10)',

  warning: '#C97A00',
  warningSoft: 'rgba(201, 122, 0, 0.11)',

  destructive: '#D13B3B',
  destructiveSoft: 'rgba(209, 59, 59, 0.10)',

  cardShadow: {
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
};

export const DarkNordicTheme: AppTheme = {
  isDark: true,
  groupedBg: '#000000',
  surface: '#1C1C1E',
  surfaceSecondary: '#2C2C2E',
  surfaceTertiary: '#262629',
  separator: 'rgba(255, 255, 255, 0.08)',

  // Dark mode authentic translucent Liquid Glass with pure #FFFFFF icons & text
  glassContent: '#FFFFFF',
  glassTintLight: 'rgba(255, 255, 255, 0.11)',
  glassFallbackBg: 'rgba(255, 255, 255, 0.11)',
  glassBorder: 'rgba(255, 255, 255, 0.16)',

  label: '#FFFFFF',
  secondaryLabel: 'rgba(235, 235, 245, 0.60)',
  tertiaryLabel: 'rgba(235, 235, 245, 0.36)',

  tint: '#5FA8D3',
  tintSoft: 'rgba(95, 168, 211, 0.15)',
  onTint: '#061926',
  accentSoft: '#8EC5E4',
  logoBg: '#2B5B84',

  positive: '#4CC38A',
  positiveSoft: 'rgba(76, 195, 138, 0.14)',

  warning: '#E09F3E',
  warningSoft: 'rgba(224, 159, 62, 0.14)',

  destructive: '#E05252',
  destructiveSoft: 'rgba(224, 82, 82, 0.14)',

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
  return scheme === 'dark' ? DarkNordicTheme : LightNordicTheme;
}
