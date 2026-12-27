// =============================================================================
// BarChart — Vertical bar chart (SVG)
// =============================================================================
// Used on the Insights screen for daily calories. Bars grow from the baseline
// on first paint and whenever the data changes. Today's bar is drawn in the
// accent; past days in a muted tint so the current day reads first. The goal
// is a dashed reference line with its value labeled at the right edge.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Rect, Line, Text as SvgText } from 'react-native-svg';

import { font, spacing, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { clamp01 } from '../utils/nutrition';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

export interface BarDatum {
  label: string;
  value: number;
  highlight?: boolean;
}

interface BarChartProps {
  data: BarDatum[];
  goal?: number;
  height?: number;
  color?: string;
  unit?: string;
}

function Bar({ x, w, h, baseline, fill, rx, delay }: { x: number; w: number; h: number; baseline: number; fill: string; rx: number; delay: number }) {
  const m = useMotion();
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = 0;
    grow.value = withTiming(1, { ...m.timing('reveal'), duration: m.ms('reveal') + delay });
  }, [h, m, grow, delay]);
  const props = useAnimatedProps(() => ({
    y: baseline - h * grow.value,
    height: Math.max(h * grow.value, 0),
  }));
  return <AnimatedRect x={x} width={w} rx={rx} fill={fill} animatedProps={props} />;
}

export function BarChart({ data, goal, height = 160, color, unit }: BarChartProps) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [width, setWidth] = useState(0);
  const resolvedColor = color ?? p.accent;

  const max = Math.max(goal ?? 0, ...data.map((d) => d.value), 1) * 1.05;
  const baseline = height - 4;
  const slot = data.length > 0 && width > 0 ? width / data.length : 0;
  const barW = Math.max(4, slot * 0.56);
  const goalY = goal !== undefined && goal > 0 ? baseline - clamp01(goal / max) * baseline : null;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ height }}>
        {width > 0 && (
          <Svg width={width} height={height}>
            {data.map((d, i) => {
              const h = clamp01(d.value / max) * baseline;
              const x = i * slot + (slot - barW) / 2;
              const fill = d.highlight ? resolvedColor : d.value > 0 ? alpha(resolvedColor, 0.38) : p.surfaceAlt;
              return (
                <Bar
                  key={`${i}-${d.label}`}
                  x={x}
                  w={barW}
                  h={Math.max(h, d.value > 0 ? 3 : 2)}
                  baseline={baseline}
                  fill={fill}
                  rx={Math.min(4, barW / 2)}
                  delay={i * 14}
                />
              );
            })}
            {goalY !== null && (
              <>
                <Line x1={0} x2={width} y1={goalY} y2={goalY} stroke={p.textFaint} strokeWidth={1} strokeDasharray="3 4" />
                <SvgText
                  x={width - 2}
                  y={goalY - 5}
                  fill={p.textFaint}
                  fontSize={10}
                  fontFamily={font.family.mono}
                  textAnchor="end"
                >
                  {`goal ${Math.round(goal ?? 0)}${unit ? ` ${unit}` : ''}`}
                </SvgText>
              </>
            )}
          </Svg>
        )}
      </View>
      <View style={styles.labels}>
        {data.map((d, i) => (
          <Text key={i} style={[styles.label, d.highlight && { color: resolvedColor, fontFamily: font.family.uiBold }]} numberOfLines={1}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    labels: { flexDirection: 'row', marginTop: spacing.xs },
    label: { flex: 1, textAlign: 'center', color: p.textFaint, fontSize: 10, fontFamily: font.family.mono },
  });
}
