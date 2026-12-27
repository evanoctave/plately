// =============================================================================
// Tap — Pressable with uniform press feedback
// =============================================================================
// Every tappable surface that isn't a `Button` goes through this so the whole
// app responds to touch the same way: a quick scale-down plus a slight dim,
// released with a snappy spring. Pass `haptic` for taps that commit something.
//
//   <Tap onPress={...} haptic="light" style={styles.row}>…</Tap>
//
// `scaleTo` defaults to 0.97; list rows typically want 0.985 so they don't
// visibly shrink inside a bordered group.

import { useCallback } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { useMotion } from '../theme/motion';

type HapticKind = 'light' | 'medium' | 'selection' | 'success' | 'none';

interface TapProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** Outer wrapper style (the animated layer). Rarely needed. */
  wrapperStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
  dimTo?: number;
  haptic?: HapticKind;
  /** Fade the element when disabled. Default true; turn off for static rows. */
  dimDisabled?: boolean;
  children?: React.ReactNode;
}

function fireHaptic(kind: HapticKind) {
  switch (kind) {
    case 'light':
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      break;
    case 'medium':
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      break;
    case 'selection':
      void Haptics.selectionAsync().catch(() => undefined);
      break;
    case 'success':
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      break;
    default:
      break;
  }
}

export function Tap({
  style,
  wrapperStyle,
  scaleTo = 0.97,
  dimTo = 0.85,
  haptic = 'none',
  dimDisabled = true,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  children,
  ...rest
}: TapProps) {
  const m = useMotion();
  const pressed = useSharedValue(0);

  const animated = useAnimatedStyle(() => ({
    opacity: 1 - pressed.value * (1 - dimTo),
    transform: [{ scale: 1 - pressed.value * (1 - scaleTo) }],
  }));

  const handlePressIn = useCallback<NonNullable<PressableProps['onPressIn']>>(
    (e) => {
      pressed.value = withTiming(1, { duration: m.ms('fast') });
      onPressIn?.(e);
    },
    [m, onPressIn, pressed],
  );

  const handlePressOut = useCallback<NonNullable<PressableProps['onPressOut']>>(
    (e) => {
      pressed.value = withSpring(0, m.spring('press'));
      onPressOut?.(e);
    },
    [m, onPressOut, pressed],
  );

  const handlePress = useCallback<NonNullable<PressableProps['onPress']>>(
    (e) => {
      if (haptic !== 'none') fireHaptic(haptic);
      onPress?.(e);
    },
    [haptic, onPress],
  );

  return (
    <Animated.View style={[animated, disabled && dimDisabled && { opacity: 0.45 }, wrapperStyle]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        style={style}
        {...rest}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
