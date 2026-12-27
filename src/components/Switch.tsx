// =============================================================================
// Switch — Animated toggle
// =============================================================================
// iOS-shaped toggle with a sprung knob and a cross-faded track color. Replaces
// the hand-rolled `alignSelf: flex-end` switches that used to jump between
// states with no motion. Fires a selection haptic on change.

import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { useSettings } from '../state/useSettings';

const TRACK_W = 46;
const TRACK_H = 28;
const KNOB = 22;
const PAD = 3;

interface SwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function Switch({ value, onValueChange, disabled, accessibilityLabel }: SwitchProps) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const m = useMotion();
  const styles = useMemo(() => makeStyles(p), [p]);
  const on = useSharedValue(value ? 1 : 0);
  // Resolved on the JS thread; worklets below only read the plain object.
  const knobSpring = m.spring('snappy');

  useEffect(() => {
    on.value = withTiming(value ? 1 : 0, m.timing('base'));
  }, [value, m, on]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [p.border, accent]),
  }));

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: withSpring(on.value * (TRACK_W - KNOB - PAD * 2), knobSpring) }],
  }));

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        void Haptics.selectionAsync().catch(() => undefined);
        onValueChange(!value);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[styles.track, trackStyle, disabled && styles.disabled]}>
        <Animated.View style={[styles.knob, knobStyle]} />
      </Animated.View>
    </Pressable>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    track: {
      width: TRACK_W,
      height: TRACK_H,
      borderRadius: radius.pill,
      padding: PAD,
      justifyContent: 'center',
    },
    knob: {
      width: KNOB,
      height: KNOB,
      borderRadius: radius.pill,
      backgroundColor: p.white,
      shadowColor: p.black,
      shadowOpacity: 0.18,
      shadowRadius: 2,
      shadowOffset: { width: 0, height: 1 },
      elevation: 2,
    },
    disabled: { opacity: 0.4 },
  });
}
