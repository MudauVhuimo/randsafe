import * as Haptics from 'expo-haptics';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import React from 'react';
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

export function SectionHeader({
  title,
  trailing,
}: {
  title: string;
  trailing?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: theme.label }]}>{title}</Text>
      {trailing}
    </View>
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
                backgroundColor: theme.isDark ? '#636366' : '#FFFFFF',
                shadowColor: '#000000',
                shadowOpacity: theme.isDark ? 0 : 0.1,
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
    <Pressable
      onPress={() => {
        hapticImpact();
        onPress();
      }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.primaryButton,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.82 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.primaryButtonText, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 8,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  groupedCard: {
    borderRadius: 16,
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
