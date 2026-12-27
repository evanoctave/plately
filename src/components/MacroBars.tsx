// =============================================================================
// MacroBars — Animated protein / carbs / fat progress bars
// =============================================================================
// Three horizontal bars stacked vertically, one per macro, each in its macro
// color. Bars ease to their value with a short stagger. No own background;
// the consumer provides container styling.

import { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { macroColors, radius, spacing, font } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { clamp01 } from '../utils/nutrition';
import { fmt } from '../utils/format';
import type { Goals } from '../data/nutrients';

interface MacroBarsProps {
  protein: number;
  carbs: number;
  fat: number;
  goals: Goals;
}

const ROWS = [
  { key: 'protein', label: 'Protein', color: macroColors.protein },
  { key: 'carbs', label: 'Carbs', color: macroColors.carbs },
  { key: 'fat', label: 'Fat', color: macroColors.fat },
] as const;

function AnimatedBar({ pct, color, delay, trackColor }: { pct: number; color: string; delay: number; trackColor: string }) {
  const m = useMotion();
  const width = useSharedValue(0);

  useEffect(() => {
    width.value = withDelay(m.reduced ? 0 : delay, withTiming(pct, m.timing('reveal')));
  }, [pct, delay, m, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${width.value * 100}%` as `${number}%`,
  }));

  return (
    <View style={[styles.track, { backgroundColor: trackColor }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, animatedStyle]} />
    </View>
  );
}

export function MacroBars({ protein, carbs, fat, goals }: MacroBarsProps) {
  const p = useTheme();
  const values = { protein, carbs, fat };
  return (
    <View style={styles.container}>
      {ROWS.map((row, i) => {
        const value = values[row.key];
        const goal = goals[row.key];
        const pct = clamp01(goal > 0 ? value / goal : 0);
        return (
          <View key={row.key} style={styles.row}>
            <View style={styles.headerRow}>
              <Text style={[styles.label, { color: p.textMuted }]}>{row.label}</Text>
              <Text style={[styles.value, { color: p.text }]}>
                {fmt(value)}
                <Text style={[styles.goal, { color: p.textFaint }]}> / {fmt(goal)} g</Text>
              </Text>
            </View>
            <AnimatedBar pct={pct} color={row.color} delay={i * 60} trackColor={p.surfaceAlt} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  row: { gap: spacing.xs },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  label: { fontSize: font.size.sm, fontFamily: font.family.uiMedium },
  value: { fontSize: font.size.sm, fontFamily: font.family.monoSemibold },
  goal: { fontFamily: font.family.mono },
  track: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
