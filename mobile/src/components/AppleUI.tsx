import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/src/theme/useTheme';

export function hapticSelection() {
  if (Platform.OS === 'ios') {
    void Haptics.selectionAsync();
  }
}

export function hapticImpact() {
  if (Platform.OS === 'ios') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
}

export function hapticSuccess() {
  if (Platform.OS === 'ios') {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }
}

const SUPPORTS_LIQUID_GLASS =
  Platform.OS === 'ios' &&
  typeof isLiquidGlassAvailable === 'function' &&
  isLiquidGlassAvailable();

/**
 * Native Apple iOS 26 Liquid Glass surface for floating navigation & control pills.
 * Always filled with crisp clean white glass in Light mode (and frosted translucent white in Dark).
 */
export function LiquidGlassSurface({
  children,
  style,
  tintColor,
  interactive = true,
  fallbackBg,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tintColor?: string;
  interactive?: boolean;
  fallbackBg?: string;
}) {
  const theme = useTheme();
  const resolvedTint = tintColor ?? theme.glassTint;

  if (SUPPORTS_LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        isInteractive={interactive}
        tintColor={resolvedTint}
        style={style}>
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        {
          backgroundColor: fallbackBg ?? theme.glassFallbackBg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.glassBorder,
        },
        theme.cardShadow,
        style,
      ]}>
      {children}
    </View>
  );
}

/**
 * Custom Randsafe "Vault Arc" vector emblem (Concept B):
 * A precision circular vault ring opening at the bottom-right for the geometric R leg.
 */
export function RandsafeLogo({
  size = 30,
  variant = 'badge',
}: {
  size?: number;
  variant?: 'badge' | 'mark';
}) {
  const theme = useTheme();

  if (variant === 'mark') {
    const primaryStroke = theme.palette === 'mono' ? theme.label : theme.tint;
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Path
          d="M35.4 53.7C23.5 55.6 12.2 47.4 10.3 35.4C8.4 23.5 16.6 12.2 28.6 10.3C40.5 8.4 51.8 16.6 53.7 28.6C54.1 31.1 54.1 33.6 53.6 36"
          stroke={primaryStroke}
          strokeWidth={5.2}
          strokeLinecap="round"
        />
        <Path
          d="M25.5 41V21.5H34C38.2 21.5 41 24.1 41 27.9C41 31.7 38.2 34.3 34 34.3H25.5"
          stroke={primaryStroke}
          strokeWidth={4.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M34.5 34.8L48.5 48.8"
          stroke={theme.accentSoft}
          strokeWidth={5.2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  const radius = Math.round(size * 0.27);
  const svgSize = Math.round(size * 0.78);

  return (
    <View
      style={[
        styles.brandBadge,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: theme.logoBg,
        },
        theme.cardShadow,
      ]}>
      <Svg width={svgSize} height={svgSize} viewBox="0 0 64 64" fill="none">
        <Path
          d="M35.4 53.7C23.5 55.6 12.2 47.4 10.3 35.4C8.4 23.5 16.6 12.2 28.6 10.3C40.5 8.4 51.8 16.6 53.7 28.6C54.1 31.1 54.1 33.6 53.6 36"
          stroke="#FFFFFF"
          strokeWidth={4.8}
          strokeLinecap="round"
        />
        <Path
          d="M25.5 41V21.5H34C38.2 21.5 41 24.1 41 27.9C41 31.7 38.2 34.3 34 34.3H25.5"
          stroke="#FFFFFF"
          strokeWidth={4.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M34.5 34.8L48.5 48.8"
          stroke="#FFFFFF"
          strokeOpacity={0.72}
          strokeWidth={5}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

/**
 * Smooth Apple-physics animated horizontal bar.
 */
export function AnimatedProgressBar({
  percent,
  color,
  trackColor,
  height = 6,
  markerPercent,
  markerColor,
}: {
  percent: number;
  color: string;
  trackColor: string;
  height?: number;
  markerPercent?: number;
  markerColor?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const widthPct = useSharedValue(0);

  useEffect(() => {
    widthPct.value = withTiming(clamped, {
      duration: 460,
      easing: Easing.out(Easing.cubic),
    });
  }, [clamped, widthPct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${widthPct.value}%`,
  }));

  return (
    <View
      style={[
        styles.barWrap,
        { height: markerPercent != null ? height + 8 : height },
      ]}>
      <View style={[styles.barTrack, { height, backgroundColor: trackColor }]}>
        <Animated.View
          style={[styles.barFill, { backgroundColor: color }, fillStyle]}
        />
      </View>
      {markerPercent != null && (
        <View
          style={[
            styles.barMarker,
            {
              left: `${Math.max(2, Math.min(98, markerPercent))}%`,
              height: height + 8,
              backgroundColor: markerColor ?? '#FFFFFF',
            },
          ]}
        />
      )}
    </View>
  );
}

export function SectionHeader({
  title,
  trailing,
  compact = false,
}: {
  title: string;
  trailing?: React.ReactNode;
  compact?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.sectionHeader, compact && styles.sectionHeaderCompact]}>
      <Text
        style={[
          compact ? styles.sectionTitleCompact : styles.sectionTitle,
          { color: compact ? theme.secondaryLabel : theme.label },
        ]}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}

export function SectionFooter({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <Text style={[styles.sectionFooter, { color: theme.secondaryLabel }]}>
      {text}
    </Text>
  );
}

export function GroupedCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.groupedCard,
        { backgroundColor: theme.surface },
        theme.cardShadow,
        style,
      ]}>
      {children}
    </View>
  );
}

export function HairlineSeparator({ insetLeft = 16 }: { insetLeft?: number }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.hairline,
        { backgroundColor: theme.separator, marginLeft: insetLeft },
      ]}
    />
  );
}

export function IconBadge({
  name,
  color,
  backgroundColor,
  size = 32,
  iconSize = 16,
  round = false,
}: {
  name: SymbolViewProps['name'];
  color: string;
  backgroundColor: string;
  size?: number;
  iconSize?: number;
  round?: boolean;
}) {
  return (
    <View
      style={[
        styles.iconBadge,
        {
          width: size,
          height: size,
          borderRadius: round ? size / 2 : 8,
          backgroundColor,
        },
      ]}>
      <SymbolView name={name} tintColor={color} size={iconSize} />
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.segmentTrack,
        { backgroundColor: theme.surfaceSecondary },
      ]}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (!selected) {
                hapticSelection();
                onChange(opt.value);
              }
            }}
            style={[
              styles.segmentThumb,
              selected && {
                backgroundColor: theme.isDark ? '#48484A' : '#FFFFFF',
                shadowColor: '#000000',
                shadowOpacity: theme.isDark ? 0 : 0.08,
                shadowRadius: 3,
                shadowOffset: { width: 0, height: 1 },
                elevation: 1,
              },
            ]}>
            <Text
              numberOfLines={1}
              style={[
                styles.segmentLabel,
                {
                  color: selected ? theme.label : theme.secondaryLabel,
                  fontWeight: selected ? '600' : '500',
                },
              ]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  tone = 'tint',
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  tone?: 'tint' | 'secondary' | 'destructive';
}) {
  const theme = useTheme();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const bg =
    tone === 'tint'
      ? theme.tint
      : tone === 'destructive'
        ? theme.destructiveSoft
        : theme.surfaceSecondary;
  const fg =
    tone === 'tint'
      ? theme.onTint
      : tone === 'destructive'
        ? theme.destructive
        : theme.label;

  return (
    <Animated.View style={animStyle}>
      <Pressable
        onPressIn={() => {
          scale.value = withSpring(0.98, { damping: 18, stiffness: 360 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 18, stiffness: 360 });
        }}
        onPress={() => {
          hapticImpact();
          onPress();
        }}
        disabled={disabled || loading}
        style={[
          styles.primaryButton,
          { backgroundColor: bg, opacity: disabled ? 0.5 : 1 },
        ]}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <Text style={[styles.primaryButtonText, { color: fg }]}>{label}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function SheetHeader({
  title,
  onCancel,
  onDone,
  doneLabel = 'Save',
  saving = false,
}: {
  title: string;
  onCancel: () => void;
  onDone?: () => void;
  doneLabel?: string;
  saving?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.sheetHeader,
        { borderBottomColor: theme.separator, backgroundColor: theme.surface },
      ]}>
      <Pressable onPress={onCancel} hitSlop={10} style={styles.sheetSideBtn}>
        <Text style={[styles.sheetCancel, { color: theme.secondaryLabel }]}>
          Cancel
        </Text>
      </Pressable>
      <Text style={[styles.sheetTitle, { color: theme.label }]} numberOfLines={1}>
        {title}
      </Text>
      <Pressable
        onPress={onDone}
        disabled={!onDone || saving}
        hitSlop={10}
        style={[styles.sheetSideBtn, styles.sheetSideRight]}>
        {saving ? (
          <ActivityIndicator size="small" color={theme.tint} />
        ) : onDone ? (
          <Text style={[styles.sheetDone, { color: theme.tint }]}>
            {doneLabel}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  brandBadge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  barWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  barTrack: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  barMarker: {
    position: 'absolute',
    width: 2,
    borderRadius: 1,
    marginLeft: -1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 18,
    marginBottom: 4,
  },
  sectionHeaderCompact: {
    paddingHorizontal: 14,
    marginTop: 16,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  sectionTitleCompact: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: -0.05,
  },
  sectionFooter: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 14,
    marginTop: -2,
  },
  groupedCard: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
  },
  iconBadge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 2,
    gap: 2,
  },
  segmentThumb: {
    flex: 1,
    minHeight: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentLabel: {
    fontSize: 13,
    letterSpacing: -0.1,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  sheetHeader: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetSideBtn: {
    minWidth: 68,
    minHeight: 44,
    justifyContent: 'center',
  },
  sheetSideRight: {
    alignItems: 'flex-end',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.3,
    flex: 1,
    textAlign: 'center',
  },
  sheetCancel: {
    fontSize: 17,
    fontWeight: '400',
  },
  sheetDone: {
    fontSize: 17,
    fontWeight: '600',
  },
});
