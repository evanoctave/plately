// =============================================================================
// Segmented — Sliding segmented control
// =============================================================================
// A row of equal-width options with a raised thumb that slides to the active
// one. Used for unit pickers (mL / oz, kg / lb), ranges (30d / 90d), and the
// onboarding unit toggles. The thumb is the same surface as a card so it
// reads as "lifted", not "colored".
//
//   <Segmented
//     options={[{ value: 'ml', label: 'mL' }, { value: 'oz', label: 'oz' }]}
//     value={unit}
//     onChange={setUnit}
//   />

import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { font, radius, shadow, spacing } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  style?: StyleProp<ViewStyle>;
  /** Compact height for inline use (e.g. a chart range picker). */
  size?: 'md' | 'sm';
}

const PAD = 3;

export function Segmented<T extends string>({ options, value, onChange, style, size = 'md' }: SegmentedProps<T>) {
  const p = useTheme();
  const m = useMotion();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segW = width > 0 ? (width - PAD * 2) / options.length : 0;
  const x = useSharedValue(index * segW);

  useEffect(() => {
    x.value = withSpring(index * segW, m.spring('snappy'));
  }, [index, segW, m, x]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
    width: segW,
  }));

  return (
    <View
      style={[styles.track, size === 'sm' && styles.trackSm, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
    >
      {segW > 0 && <Animated.View style={[styles.thumb, thumbStyle]} />}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (active) return;
              void Haptics.selectionAsync().catch(() => undefined);
              onChange(opt.value);
            }}
            style={[styles.segment, size === 'sm' && styles.segmentSm]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={opt.label}
          >
            <Text style={[styles.label, size === 'sm' && styles.labelSm, active && styles.labelActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    track: {
      flexDirection: 'row',
      backgroundColor: p.surfaceAlt,
      borderRadius: radius.md,
      padding: PAD,
      position: 'relative',
    },
    trackSm: { borderRadius: radius.pill },
    thumb: {
      position: 'absolute',
      top: PAD,
      bottom: PAD,
      left: PAD,
      backgroundColor: p.surface,
      borderRadius: radius.md - PAD,
      ...shadow.card,
      shadowOpacity: 0.08,
    },
    segment: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.sm + 2,
    },
    segmentSm: { paddingVertical: 6 },
    label: {
      color: p.textMuted,
      fontSize: font.size.sm,
      fontFamily: font.family.uiSemibold,
    },
    labelSm: { fontSize: font.size.xs },
    labelActive: { color: p.text },
  });
}
