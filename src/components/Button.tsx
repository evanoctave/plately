// =============================================================================
// Button — The one button
// =============================================================================
// Variants: primary (accent fill), secondary (raised neutral), ghost (text),
// danger (outlined red). Sizes: md (52pt, full-width footers) and sm (40pt,
// inline). Press feedback is a quick scale + dim released on a spring; a light
// haptic fires on press. The loading state keeps the button's width so the
// layout doesn't jump when a spinner replaces the label.

import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { radius, spacing, font } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  icon,
  style,
}: ButtonProps) {
  const p = useTheme();
  const m = useMotion();
  const styles = useMemo(() => makeStyles(p), [p]);
  const isDisabled = disabled || loading;
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 1 - pressed.value * 0.12,
    transform: [{ scale: 1 - pressed.value * 0.03 }],
  }));

  const handlePressIn = () => {
    if (isDisabled) return;
    pressed.value = withTiming(1, { duration: m.ms('fast') });
  };

  const handlePressOut = () => {
    pressed.value = withSpring(0, m.spring('press'));
  };

  const handlePress = () => {
    if (isDisabled) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onPress();
  };

  const labelColor = variant === 'primary' ? p.onAccent : variant === 'danger' ? p.red : p.text;

  return (
    <Animated.View style={[animatedStyle, isDisabled && styles.disabled, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
        accessibilityLabel={label}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        style={[styles.base, styles[variant], size === 'sm' && styles.sm]}
      >
        <View style={[styles.content, loading && styles.contentHidden]}>
          {icon}
          <Text style={[styles.label, size === 'sm' && styles.labelSm, { color: labelColor }]}>{label}</Text>
        </View>
        {loading && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={styles.spinner}>
              <ActivityIndicator color={labelColor} />
            </View>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    base: {
      minHeight: 52,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xl,
    },
    sm: { minHeight: 40, paddingHorizontal: spacing.lg, borderRadius: radius.md },
    content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    contentHidden: { opacity: 0 },
    spinner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    primary: { backgroundColor: p.accent },
    secondary: {
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    ghost: { backgroundColor: 'transparent' },
    danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: p.red },
    disabled: { opacity: 0.4 },
    label: {
      fontSize: font.size.lg,
      fontFamily: font.family.uiSemibold,
      letterSpacing: -0.2,
    },
    labelSm: { fontSize: font.size.md },
  });
}
