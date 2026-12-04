import { SymbolView } from 'expo-symbols';
import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  type BrandPalette,
  type HeroStyle,
  useAppConfig,
} from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';
import {
  GroupedCard,
  HairlineSeparator,
  hapticSelection,
  RandsafeLogo,
  SectionFooter,
  SectionHeader,
  SheetHeader,
} from './AppleUI';

const PALETTE_OPTIONS: {
  key: BrandPalette;
  title: string;
  subtitle: string;
  swatch: string;
  accent: string;
}[] = [
  {
    key: 'nordic',
    title: 'Nordic Steel',
    subtitle: 'Calm Scandinavian slate-blue on clean Apple neutrals',
    swatch: '#2B5B84',
    accent: '#6EA3C7',
  },
  {
    key: 'sapphire',
    title: 'Sapphire Blue',
    subtitle: 'Crisp Apple blue with airy sky-blue accents',
    swatch: '#007AFF',
    accent: '#5AC8FA',
  },
  {
    key: 'mono',
    title: 'Monochrome',
    subtitle: 'Pure Apple monochrome surfaces with blue interactive tint',
    swatch: '#1C1C1E',
    accent: '#007AFF',
  },
];

const HERO_OPTIONS: {
  key: HeroStyle;
  title: string;
  subtitle: string;
}[] = [
  {
    key: 'card',
    title: 'Apple Card',
    subtitle: 'Clean white / dark grouped card with balanced hierarchy',
  },
  {
    key: 'deepBlue',
    title: 'Deep Blue Card',
    subtitle: 'Deep blue vault card with crisp white balance typography',
  },
  {
    key: 'borderless',
    title: 'Borderless Canvas',
    subtitle: 'Apple Cash style — giant balance directly on the canvas',
  },
];

export function AppearanceControls() {
  const theme = useTheme();
  const { palette, heroStyle, setPalette, setHeroStyle } = useAppConfig();

  return (
    <View style={styles.controlsWrap}>
      <SectionHeader title="Color palette" compact />
      <GroupedCard>
        {PALETTE_OPTIONS.map((opt, idx) => {
          const selected = palette === opt.key;
          return (
            <React.Fragment key={opt.key}>
              {idx > 0 && <HairlineSeparator insetLeft={54} />}
              <Pressable
                onPress={() => {
                  hapticSelection();
                  void setPalette(opt.key);
                }}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: theme.surfaceTertiary },
                ]}>
                <View style={styles.swatchWrap}>
                  <View
                    style={[styles.swatchMain, { backgroundColor: opt.swatch }]}
                  />
                  <View
                    style={[
                      styles.swatchAccent,
                      {
                        backgroundColor: opt.accent,
                        borderColor: theme.surface,
                      },
                    ]}
                  />
                </View>
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    {opt.title}
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    {opt.subtitle}
                  </Text>
                </View>
                {selected && (
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    tintColor={theme.tint}
                    size={16}
                  />
                )}
              </Pressable>
            </React.Fragment>
          );
        })}
      </GroupedCard>

      <SectionHeader title="Today balance style" compact />
      <GroupedCard>
        {HERO_OPTIONS.map((opt, idx) => {
          const selected = heroStyle === opt.key;
          return (
            <React.Fragment key={opt.key}>
              {idx > 0 && <HairlineSeparator insetLeft={16} />}
              <Pressable
                onPress={() => {
                  hapticSelection();
                  void setHeroStyle(opt.key);
                }}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: theme.surfaceTertiary },
                ]}>
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: theme.label }]}>
                    {opt.title}
                  </Text>
                  <Text
                    style={[styles.footnote, { color: theme.secondaryLabel }]}>
                    {opt.subtitle}
                  </Text>
                </View>
                {selected && (
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    tintColor={theme.tint}
                    size={16}
                  />
                )}
              </Pressable>
            </React.Fragment>
          );
        })}
      </GroupedCard>
      <SectionFooter text="Changes apply immediately across every screen and save automatically on this device." />
    </View>
  );
}

export function AppearanceSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safe, { backgroundColor: theme.groupedBg }]}
        edges={['top', 'bottom']}>
        <SheetHeader
          title="Appearance"
          onCancel={onClose}
          onDone={onClose}
          doneLabel="Done"
        />
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}>
          <GroupedCard style={styles.brandPreview}>
            <RandsafeLogo size={46} />
            <View style={styles.flexOne}>
              <Text style={[styles.brandName, { color: theme.label }]}>
                Randsafe
              </Text>
              <Text style={[styles.footnote, { color: theme.secondaryLabel }]}>
                Switch palettes and balance styles live — keep whichever feels
                cleanest on your screen.
              </Text>
            </View>
          </GroupedCard>

          <AppearanceControls />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
    gap: 10,
  },
  controlsWrap: {
    gap: 8,
  },
  brandPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
  },
  brandName: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 56,
    gap: 12,
  },
  swatchWrap: {
    width: 28,
    height: 28,
    position: 'relative',
    justifyContent: 'center',
  },
  swatchMain: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  swatchAccent: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
  },
  flexOne: {
    flex: 1,
  },
});
