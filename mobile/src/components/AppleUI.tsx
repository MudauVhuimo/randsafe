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
 * Native Apple iOS 26 Liquid Glass surface for floating navigation & control pills,
 * with clean fallback for older iOS, Android, and Web.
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

  if (SUPPORTS_LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        isInteractive={interactive}
        tintColor={tintColor}
        style={style}>
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        { backgroundColor: fallbackBg ?? theme.surface },
        theme.cardShadow,
        style,
      ]}>
      {children}
    </View>
  );
}

/**
 * Bespoke Randsafe geometric emblem: Reserve Pine outer vault shield with Champagne Gold seal.
 */
export function RandsafeMark({ size = 28 }: { size?: number }) {
  const theme = useTheme();
  const radius = Math.round(size * 0.28);
  return (
    <View
      style={[
        styles.brandMark,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: theme.vaultBg,
          borderColor: theme.vaultBorder,
        },
      ]}>
      <View
        style={[
          styles.brandMarkInner,
          {
            width: Math.round(size * 0.48),
            height: Math.round(size * 0.48),
            borderRadius: Math.round(size * 0.14),
            borderColor: theme.vaultGold,
          },
        ]}>
        <View
          style={[
            styles.brandMarkCore,
            {
              width: Math.round(size * 0.16),
              height: Math.round(size * 0.16),
              borderRadius: Math.round(size * 0.08),
              backgroundColor: theme.vaultGold,
            },
          ]}
        />
      </View>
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
    <View style={[styles.barWrap, { height: markerPercent != null ? height + 8 : height }]}>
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
                backgroundColor: theme.isDark ? '#3B423E' : '#FFFFFF',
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
  brandMark: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkInner: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkCore: {},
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
