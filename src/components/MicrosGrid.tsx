// =============================================================================
// MicrosGrid — Eight tracked micronutrients
// =============================================================================
// Sodium, potassium, calcium, iron, magnesium, vitamin A/C/D as a two-column
// grid. Each cell shows the amount and a thin "% of Daily Value" bar. The bar
// color carries state: muted while under, accent once the DV is met, amber
// when well over (sodium is the one people watch for).

import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';

import { MICRO_META, type Nutrition } from '../data/nutrients';
import { radius, spacing, font } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { clamp01 } from '../utils/nutrition';
import { fmt } from '../utils/format';

export function MicrosGrid({ nutrition }: { nutrition: Nutrition }) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const styles = useMemo(() => makeStyles(p), [p]);
  return (
    <View style={styles.grid}>
      {MICRO_META.map((meta) => {
        const amount = nutrition[meta.key];
        const ratio = meta.dailyValue > 0 ? amount / meta.dailyValue : 0;
        const pctLabel = Math.round(ratio * 100);
        const fillColor = ratio >= 1.5 ? p.amber : ratio >= 1 ? accent : p.textFaint;
        return (
          <View key={meta.key} style={styles.cell}>
            <View style={styles.head}>
              <Text style={styles.label}>{meta.label}</Text>
              <Text style={[styles.pct, ratio >= 1 && { color: fillColor }]}>{pctLabel}%</Text>
            </View>
            <Text style={styles.amount}>
              {fmt(amount)}
              <Text style={styles.unit}> {meta.unit}</Text>
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${clamp01(ratio) * 100}%`, backgroundColor: fillColor }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    cell: {
      width: '48%',
      flexGrow: 1,
      backgroundColor: p.surface,
      borderRadius: radius.md,
      padding: spacing.md,
      gap: 4,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    label: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiMedium },
    pct: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.mono },
    amount: { color: p.text, fontSize: font.size.md, fontFamily: font.family.monoSemibold, letterSpacing: -0.2 },
    unit: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.mono, letterSpacing: 0 },
    track: {
      height: 3,
      borderRadius: radius.pill,
      backgroundColor: p.surfaceAlt,
      overflow: 'hidden',
      marginTop: 4,
    },
    fill: { height: '100%', borderRadius: radius.pill },
  });
}
