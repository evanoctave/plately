// =============================================================================
// InsightsScreen — Two-week trends
// =============================================================================
// Top line: streak and days logged, as plain stats (no stat-card template).
// Then the calorie bar chart with the goal line, then averages against goals.

import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import { BarChart, type BarDatum } from '../components/BarChart';
import { Card, SectionTitle } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { spacing, font, radius, macroColors } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { getDailyTotals, getAllLoggedDayKeys, type DayTotals } from '../db/stats';
import { useSettings } from '../state/useSettings';
import { useDiaryRevision } from '../state/useDiary';
import { lastNDays, average, computeStreak, dayOfMonth } from '../utils/stats';
import { dayKey } from '../utils/date';
import { fmt, fmtInt } from '../utils/format';
import { clamp01 } from '../utils/nutrition';
import { mlToDisplay } from '../state/useSettings';

const RANGE_DAYS = 14;

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2 },
    title: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold, letterSpacing: -0.8, paddingTop: spacing.sm },
    subtitle: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiMedium, marginTop: 1 },

    stats: {
      flexDirection: 'row',
      marginTop: spacing.xl,
      paddingVertical: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    stat: { flex: 1, gap: 2 },
    statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: p.border, marginHorizontal: spacing.lg },
    statValue: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.monoBold, letterSpacing: -1 },
    statUnit: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.ui },
    statLabel: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiMedium },

    avgCard: { gap: spacing.md },
    avgRow: { gap: spacing.xs },
    avgHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    avgLabel: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiMedium },
    avgValue: { color: p.text, fontSize: font.size.sm, fontFamily: font.family.monoSemibold },
    avgGoal: { color: p.textFaint, fontFamily: font.family.mono },
    avgTrack: { height: 6, borderRadius: radius.pill, backgroundColor: p.surfaceAlt, overflow: 'hidden' },
    avgFill: { height: '100%', borderRadius: radius.pill },
    avgNote: { color: p.textFaint, fontSize: font.size.xs, marginTop: spacing.xs },
  });
}

export function InsightsScreen() {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  const goals = useSettings((s) => s.goals);
  const accent = useSettings((s) => s.accent);
  const waterUnit = useSettings((s) => s.waterUnit);
  const revision = useDiaryRevision((s) => s.revision);

  const [totals, setTotals] = useState<DayTotals[]>([]);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    void revision;
    setLoading(true);
    try {
      const days = lastNDays(RANGE_DAYS);
      const [daily, allKeys] = await Promise.all([getDailyTotals(days), getAllLoggedDayKeys()]);
      setTotals(daily);
      setStreak(computeStreak(allKeys));
    } finally {
      setLoading(false);
    }
  }, [revision]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const loggedDays = totals.filter((d) => d.itemCount > 0 || d.water > 0);
  const activeDays = loggedDays.length;

  const avgCalories = average(loggedDays.map((d) => d.calories));
  const avgProtein = average(loggedDays.map((d) => d.protein));
  const avgWater = average(loggedDays.map((d) => d.water));

  const today = dayKey();
  const calorieBars: BarDatum[] = totals.map((d) => ({
    label: dayOfMonth(d.day),
    value: d.calories,
    highlight: d.day === today,
  }));

  const hasData = activeDays > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={p.textMuted} />}
      >
        <Text style={styles.title}>Insights</Text>
        <Text style={styles.subtitle}>Last {RANGE_DAYS} days</Text>

        {!hasData ? (
          <EmptyState
            icon="chart-bar"
            title="Trends appear after a few days"
            hint="Keep logging. Calories, protein, and water averages show up here once there is something to compare."
          />
        ) : (
          <>
            <View style={styles.stats}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>
                  {streak}
                  <Text style={styles.statUnit}> {streak === 1 ? 'day' : 'days'}</Text>
                </Text>
                <Text style={styles.statLabel}>Current streak</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <Text style={styles.statValue}>
                  {activeDays}
                  <Text style={styles.statUnit}> of {RANGE_DAYS}</Text>
                </Text>
                <Text style={styles.statLabel}>Days logged</Text>
              </View>
            </View>

            <SectionTitle>Calories per day</SectionTitle>
            <Card>
              <BarChart data={calorieBars} goal={goals.calories} unit="kcal" color={accent} />
            </Card>

            <SectionTitle>Daily averages</SectionTitle>
            <Card style={styles.avgCard}>
              <AvgRow
                label="Calories"
                value={fmtInt(avgCalories)}
                goal={`${fmtInt(goals.calories)} kcal`}
                pct={goals.calories > 0 ? avgCalories / goals.calories : 0}
                color={accent}
                styles={styles}
              />
              <AvgRow
                label="Protein"
                value={fmt(avgProtein)}
                goal={`${fmtInt(goals.protein)} g`}
                pct={goals.protein > 0 ? avgProtein / goals.protein : 0}
                color={macroColors.protein}
                styles={styles}
              />
              <AvgRow
                label="Water"
                value={String(mlToDisplay(avgWater, waterUnit))}
                goal={`${mlToDisplay(goals.water, waterUnit)} ${waterUnit}`}
                pct={goals.water > 0 ? avgWater / goals.water : 0}
                color={p.water}
                styles={styles}
              />
              <Text style={styles.avgNote}>Averaged over the days you logged.</Text>
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function AvgRow({
  label,
  value,
  goal,
  pct,
  color,
  styles,
}: {
  label: string;
  value: string;
  goal: string;
  pct: number;
  color: string;
  styles: ReturnType<typeof makeStyles>;
}) {
  const width = `${clamp01(pct) * 100}%` as const;
  return (
    <View style={styles.avgRow}>
      <View style={styles.avgHeader}>
        <Text style={styles.avgLabel}>{label}</Text>
        <Text style={styles.avgValue}>
          {value}
          <Text style={styles.avgGoal}> / {goal}</Text>
        </Text>
      </View>
      <View style={styles.avgTrack}>
        <View style={[styles.avgFill, { width, backgroundColor: color }]} />
      </View>
    </View>
  );
}
