// =============================================================================
// AppearanceScreen — Color scheme, accent, app icon
// =============================================================================

import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Icon } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SectionTitle } from '../components/Card';
import { ListGroup, ListRow } from '../components/ListRow';
import { Switch } from '../components/Switch';
import { Tap } from '../components/Tap';
import { Logo } from '../components/Logo';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { useSettings, DEFAULT_ACCENT } from '../state/useSettings';

const ACCENTS: { hex: string; name: string }[] = [
  { hex: DEFAULT_ACCENT, name: 'Emerald' },
  { hex: '#0A84FF', name: 'Ocean' },
  { hex: '#30B0C7', name: 'Teal' },
  { hex: '#FF9F0A', name: 'Amber' },
  { hex: '#FF453A', name: 'Coral' },
  { hex: '#BF5AF2', name: 'Grape' },
  { hex: '#FF375F', name: 'Rose' },
  { hex: '#E0B400', name: 'Sun' },
];

const ICONS: { key: string; name: string; tile: string; mark?: string }[] = [
  { key: 'default', name: 'Classic', tile: DEFAULT_ACCENT },
  { key: 'dark', name: 'Midnight', tile: '#15140F' },
  { key: 'mono', name: 'Mono', tile: '#F2F1EC', mark: '#15140F' },
];

function Swatch({ hex, name, selected, onPress, p }: { hex: string; name: string; selected: boolean; onPress: () => void; p: ReturnType<typeof useTheme> }) {
  const m = useMotion();
  const styles = useMemo(() => makeStyles(p), [p]);
  const ringSpring = m.spring('snappy');
  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(selected ? 1 : 0.6, ringSpring) }],
    opacity: withSpring(selected ? 1 : 0, ringSpring),
  }));
  return (
    <Tap
      wrapperStyle={styles.swatchCell}
      style={styles.swatchInner}
      onPress={onPress}
      haptic="selection"
      scaleTo={0.92}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={name}
    >
      <View style={styles.swatchOuter}>
        <Animated.View style={[styles.swatchRing, { borderColor: hex }, ringStyle]} />
        <View style={[styles.swatch, { backgroundColor: hex }]}>
          {selected && <Icon name="check" size={20} color={p.white} />}
        </View>
      </View>
      <Text style={[styles.swatchName, selected && styles.swatchNameOn]} numberOfLines={1}>
        {name}
      </Text>
    </Tap>
  );
}

export function AppearanceScreen() {
  const p = useTheme();
  const { accent, setAccent, appIcon, setAppIcon, darkMode, setDarkMode } = useSettings();
  const styles = useMemo(() => makeStyles(p), [p]);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SectionTitle>Theme</SectionTitle>
        <ListGroup>
          <ListRow
            icon="moon"
            title="Dark mode"
            subtitle="Dark surfaces, same accent"
            trailing={<Switch value={darkMode} onValueChange={setDarkMode} accessibilityLabel="Dark mode" />}
          />
        </ListGroup>

        <SectionTitle>Accent</SectionTitle>
        <View style={styles.swatchGrid}>
          {ACCENTS.map((a) => (
            <Swatch
              key={a.hex}
              hex={a.hex}
              name={a.name}
              selected={accent.toLowerCase() === a.hex.toLowerCase()}
              onPress={() => setAccent(a.hex)}
              p={p}
            />
          ))}
        </View>
        <Text style={styles.note}>Used for progress, the active tab, and primary buttons.</Text>

        <SectionTitle>App icon</SectionTitle>
        <ListGroup>
          {ICONS.map((ic) => {
            const selected = appIcon === ic.key;
            return (
              <ListRow
                key={ic.key}
                title={ic.name}
                onPress={() => setAppIcon(ic.key)}
                chevron={false}
                trailing={
                  <View style={styles.iconTrailing}>
                    <Logo size={34} color={ic.tile} markColor={ic.mark} />
                    <Icon
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={selected ? accent : p.textFaint}
                    />
                  </View>
                }
              />
            );
          })}
        </ListGroup>
        <Text style={styles.note}>
          Alternate icons apply once their image assets ship with the app. Your choice is saved now.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl },
    swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md, paddingVertical: spacing.xs },
    swatchCell: { width: '25%' },
    swatchInner: { alignItems: 'center', gap: spacing.xs + 2 },
    swatchOuter: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
    swatchRing: { ...StyleSheet.absoluteFillObject, borderRadius: radius.pill, borderWidth: 2 },
    swatch: {
      width: 42,
      height: 42,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchName: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiMedium, textAlign: 'center' },
    swatchNameOn: { color: p.text },
    note: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 17, marginTop: spacing.sm, paddingHorizontal: spacing.xs },
    iconTrailing: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  });
}
