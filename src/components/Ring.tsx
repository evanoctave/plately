// =============================================================================
// Ring — Animated progress ring (with two variants)
// =============================================================================
// Two exports:
//
//   Ring    — Inline ring. Optionally renders an Ionicons glyph OR a short
//             label (e.g. "42%") in the center. Progress beyond 1 draws a
//             second lap in the `overColor` on top of the full first lap so
//             "over goal" reads as a distinct state, not a stuck-full ring.
//
//   BigRing — Larger ring with centered value / goal / caption text (used by
//             the DayDetail screen).
//
// Both use react-native-svg + reanimated and honor Reduce Motion.

import { useEffect, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { useSharedValue, useAnimatedProps, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Icon, type IconName } from '../components/Icon';

import { font } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { clamp01 } from '../utils/nutrition';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface RingProps {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  /** Color of the second lap when progress > 1. Defaults to amber. */
  overColor?: string;
  icon?: IconName;
  iconColor?: string;
  /** Short centered text, e.g. "42%". Ignored when `icon` is set. */
  label?: string;
  labelColor?: string;
}

export function Ring({
  progress,
  size = 56,
  strokeWidth = 6,
  color,
  trackColor,
  overColor,
  icon,
  iconColor,
  label,
  labelColor,
}: RingProps) {
  const p = useTheme();
  const m = useMotion();
  const resolvedColor = color ?? p.accent;
  const resolvedTrackColor = trackColor ?? p.surfaceAlt;
  const resolvedOver = overColor ?? p.amber;

  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const firstLap = clamp01(progress);
  const secondLap = clamp01(progress - 1);
  const firstOffset = useSharedValue(circumference);
  const secondOffset = useSharedValue(circumference);

  useEffect(() => {
    firstOffset.value = withTiming(circumference * (1 - firstLap), m.timing('reveal'));
    secondOffset.value = withTiming(circumference * (1 - secondLap), m.timing('reveal'));
  }, [firstLap, secondLap, circumference, m, firstOffset, secondOffset]);

  const firstProps = useAnimatedProps(() => ({ strokeDashoffset: firstOffset.value }));
  const secondProps = useAnimatedProps(() => ({ strokeDashoffset: secondOffset.value }));

  const rotate = `rotate(-90 ${size / 2} ${size / 2})`;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={resolvedTrackColor} strokeWidth={strokeWidth} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={resolvedColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          animatedProps={firstProps}
          fill="none"
          transform={rotate}
        />
        {progress > 1 && (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={resolvedOver}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            animatedProps={secondProps}
            fill="none"
            transform={rotate}
          />
        )}
      </Svg>
      {(icon || label) && (
        <View style={styles.center} pointerEvents="none">
          {icon ? (
            <Icon name={icon} size={Math.round(size * 0.42)} color={iconColor ?? resolvedColor} />
          ) : (
            <Text
              style={{
                color: labelColor ?? p.text,
                fontSize: Math.max(10, Math.round(size * 0.2)),
                fontFamily: font.family.monoSemibold,
                letterSpacing: -0.3,
              }}
            >
              {label}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

interface BigRingProps {
  progress: number;
  value: number;
  goal: number;
  label: string;
  unit?: string;
  size?: number;
  color?: string;
}

export function BigRing({ progress, value, goal, label, unit = '', size = 172, color }: BigRingProps) {
  const p = useTheme();
  const m = useMotion();
  const bigStyles = useMemo(() => makeBigStyles(p), [p]);
  const resolvedColor = color ?? p.accent;

  const strokeWidth = 13;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const targetOffset = circumference * (1 - clamp01(progress));
  const over = value > goal;
  const strokeColor = over ? p.amber : resolvedColor;
  const animatedOffset = useSharedValue(circumference);

  useEffect(() => {
    animatedOffset.value = withTiming(targetOffset, m.timing('reveal'));
  }, [targetOffset, m, animatedOffset]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: animatedOffset.value }));

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={p.surfaceAlt} strokeWidth={strokeWidth} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={bigStyles.center} pointerEvents="none">
        <Text style={bigStyles.value}>{Math.round(value)}</Text>
        <Text style={bigStyles.label}>
          of {Math.round(goal)}
          {unit ? ` ${unit}` : ''}
        </Text>
        <Text style={bigStyles.caption}>{label}</Text>
      </View>
    </View>
  );
}

function makeBigStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    value: { color: p.text, fontSize: 32, fontFamily: font.family.monoBold, letterSpacing: -1 },
    label: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.ui, marginTop: 2 },
    caption: {
      color: p.textFaint,
      fontSize: font.size.xs,
      fontFamily: font.family.uiMedium,
      marginTop: 4,
      textTransform: 'uppercase',
      letterSpacing: 1,
    },
  });
}
