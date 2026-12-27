// =============================================================================
// WaterTracker — Daily hydration progress + quick-add chips
// =============================================================================
// A thin bar that animates to consumed / goal, the amounts in the user's
// unit, and two quick-add chips. The bar switches to the accent once the goal
// is met so "done" is visible at a glance.

import { useEffect, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Icon } from '../components/Icon';

import { Tap } from './Tap';
import { radius, spacing, font, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { clamp01 } from '../utils/nutrition';
import { mlToDisplay, useSettings } from '../state/useSettings';

interface WaterTrackerProps {
  consumedMl: number;
  goalMl: number;
  onAdd: (ml: number) => void;
}

const QUICK_ADDS_ML = [250, 500];

export function WaterTracker({ consumedMl, goalMl, onAdd }: WaterTrackerProps) {
  const p = useTheme();
  const m = useMotion();
  const styles = useMemo(() => makeStyles(p), [p]);
  const unit = useSettings((s) => s.waterUnit);
  const pct = clamp01(goalMl > 0 ? consumedMl / goalMl : 0);
  const met = goalMl > 0 && consumedMl >= goalMl;
  const fill = useSharedValue(0);

  useEffect(() => {
    fill.value = withTiming(pct, m.timing('reveal'));
  }, [pct, m, fill]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Icon name="water" size={16} weight="fill" color={p.water} />
          <Text style={styles.title}>Water</Text>
        </View>
        <Text style={styles.amount}>
          <Text style={styles.amountStrong}>{mlToDisplay(consumedMl, unit)}</Text>
          {' / '}
          {mlToDisplay(goalMl, unit)} {unit}
        </Text>
      </View>

      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: met ? p.accent : p.water }, fillStyle]} />
      </View>

      <View style={styles.buttons}>
        {QUICK_ADDS_ML.map((ml) => (
          <Tap
            key={ml}
            onPress={() => onAdd(ml)}
            haptic="light"
            scaleTo={0.95}
            accessibilityRole="button"
            accessibilityLabel={`Add ${mlToDisplay(ml, unit)} ${unit} of water`}
            style={styles.chip}
          >
            <Icon name="plus" size={14} weight="bold" color={p.water} />
            <Text style={styles.chipText}>
              {mlToDisplay(ml, unit)} {unit}
            </Text>
          </Tap>
        ))}
      </View>
    </View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    container: { gap: spacing.md },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
    title: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    amount: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono },
    amountStrong: { color: p.text, fontFamily: font.family.monoSemibold },
    track: { height: 8, borderRadius: radius.pill, backgroundColor: p.surfaceAlt, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radius.pill },
    buttons: { flexDirection: 'row', gap: spacing.sm },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: alpha(p.water, 0.12),
    },
    chipText: { color: p.water, fontSize: font.size.sm, fontFamily: font.family.monoSemibold },
  });
}
